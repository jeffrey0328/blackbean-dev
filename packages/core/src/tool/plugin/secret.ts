export * as SecretTool from "./secret.js"

import { chmod, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { ToolFailure } from "@opencode/ai/effect"
import type { Context } from "@opencode/plugin/effect/plugin"
import { Tool } from "@opencode/schema/tool"
import { Global } from "@opencode/util/global"
import { Effect, Schema, Stream } from "effect"
import { Environment } from "../../environment/index.js"
import { Form } from "../../form.js"
import { Permission } from "../../permission.js"

export const name = "request_secret"

export const description = `Ask the user to type passwords, API keys, tokens or other private values into a masked input in the chat. Use it whenever you need such a value; never ask the user to send one as a chat message.
Each value is saved to its own temporary file (the raw value, no trailing newline) and you get only the file paths. Have commands read the file directly, for example \`$(cat <path>)\` in a POSIX shell or \`(Get-Content -Raw <path>)\` in PowerShell, or pass the path to a tool that accepts a secret file. Do not print, read, copy or commit the value.
The files are deleted when your current run ends (finished, failed or interrupted). Ask again if you need a value later.`

export const Input = Schema.Struct({
  secrets: Schema.Array(
    Schema.Struct({
      name: Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,64}$/)).annotate({
        description: "File name for this value: letters, digits, _ or -, for example github_token.",
      }),
      label: Schema.String.check(Schema.isNonEmpty()).annotate({
        description: "What the user should type, shown above the input, in the user's language.",
      }),
      reason: Schema.optionalKey(Schema.String).annotate({
        description: "What the value will be used for, shown under the label, in the user's language.",
      }),
    }),
  ).check(Schema.isNonEmpty()),
})

export const Output = Schema.Struct({
  files: Schema.Array(Schema.Struct({ name: Schema.String, path: Schema.String })),
})

export class CancelledError extends Schema.TaggedError<CancelledError>()("SecretTool.CancelledError", {}) {
  override get message() {
    return "The user dismissed the private input"
  }
}

// Values shorter than this would mask unrelated text.
const MIN_REDACTED = 4
const MASK = "[secret]"

export const Plugin = {
  id: "opencode.tool.secret",
  effect: Effect.fn("SecretTool.Plugin")(function* (ctx: Context) {
    const environment = yield* Environment.Service
    // The files are on this server's disk, so only a local session's commands can read them.
    if (!environment.local || ctx.location.workspaceID !== undefined) return
    const forms = yield* Form.Service
    const permission = yield* Permission.Service
    const global = yield* Global.Service
    const root = path.join(global.tmp, "secrets")
    // The shell tool keeps every command's raw output here.
    const captures = path.join(global.data, "shell")
    const own = path.join(root, String(process.pid))
    // Sessions holding secret files, with when the first one was saved.
    const sessions = new Map<string, number>()
    // Kept after the files are gone: background work may still print a value.
    const values = new Set<string>()
    const remove = (directory: string) =>
      Effect.promise(() => rm(directory, { recursive: true, force: true }).catch(() => undefined))
    const redact = (text: string) => Array.from(values).reduce((result, value) => result.replaceAll(value, MASK), text)
    const scrub = <A>(input: A): A =>
      JSON.parse(JSON.stringify(input), (_, value) => (typeof value === "string" ? redact(value) : value))
    const release = (sessionID: string, since: number) =>
      remove(path.join(own, sessionID)).pipe(
        Effect.andThen(Effect.promise(() => redactFiles(captures, since, Array.from(values)).catch(() => undefined))),
      )

    // Files a crashed or killed server left behind.
    for (const pid of yield* Effect.promise(() => readdir(root).catch(() => []))) {
      if (!alive(Number(pid))) yield* remove(path.join(root, pid))
    }
    yield* Effect.addFinalizer(() =>
      Effect.forEach(sessions, ([sessionID, since]) => release(sessionID, since), { discard: true }),
    )

    yield* ctx.event
      .subscribe({
        types: ["session.execution.succeeded", "session.execution.failed", "session.execution.interrupted"],
      })
      .pipe(
        Stream.runForEach((event) => {
          const since = sessions.get(event.data.sessionID)
          if (since === undefined) return Effect.void
          sessions.delete(event.data.sessionID)
          return release(event.data.sessionID, since)
        }),
        Effect.forkScoped({ startImmediately: true }),
      )

    yield* ctx.tool.hook("execute.after", (event) =>
      Effect.sync(() => {
        if (values.size === 0) return
        if (event.status === "error") {
          event.error = new Tool.Error({
            message: redact(event.error.message),
            metadata: event.error.metadata === undefined ? undefined : scrub(event.error.metadata),
          })
          return
        }
        event.result = scrub(event.result)
      }),
    )

    yield* ctx.tool
      .transform((editor) =>
        editor.add({
          name,
          options: { codemode: false, permission: "question" },
          description,
          input: Input,
          output: Output,
          execute: (input, context) =>
            Effect.gen(function* () {
              yield* permission
                .assert({ action: "question", resources: ["*"], ...Permission.invocation(context) })
                .pipe(Effect.mapError((error) => new ToolFailure({ message: "Permission denied: question", error })))
              const fields = input.secrets.map(
                (secret, index): Form.Field => ({
                  key: `s${index}`,
                  type: "string",
                  format: "secret",
                  title: secret.label,
                  description: secret.reason,
                  required: true,
                }),
              )
              const state = yield* forms
                .ask({
                  sessionID: context.sessionID,
                  title: "Private input",
                  metadata: { kind: "secret", tool: { messageID: context.messageID, id: context.id } },
                  fields: [fields[0], ...fields.slice(1)],
                })
                .pipe(Effect.orDie)
              if (state.status === "cancelled" && state.message !== undefined)
                return yield* new ToolFailure({ message: state.message })
              // A defect for the same reason as the question tool: a dismissal ends the step.
              if (state.status !== "answered") return yield* Effect.die(new CancelledError())

              const directory = path.join(own, context.sessionID)
              if (!sessions.has(context.sessionID)) sessions.set(context.sessionID, Date.now())
              const files = yield* Effect.promise(async () => {
                await mkdir(directory, { recursive: true, mode: 0o700 })
                return Promise.all(
                  input.secrets.map(async (secret, index) => {
                    const value = String(state.answer[`s${index}`])
                    if (value.length >= MIN_REDACTED) values.add(value)
                    const file = path.join(directory, secret.name)
                    await writeFile(file, value, { mode: 0o600 })
                    await chmod(file, 0o600)
                    return { name: secret.name, path: file }
                  }),
                )
              })
              return {
                output: { files },
                content: `Saved privately. These files are deleted when this run ends:\n${files.map((file) => `${file.name}: ${file.path}`).join("\n")}`,
              }
            }),
        }),
      )
      .pipe(Effect.orDie)
  }),
}

// Works on bytes, so output in any encoding keeps everything but the value itself.
async function redactFiles(directory: string, since: number, values: ReadonlyArray<string>) {
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const file = path.join(entry.parentPath, entry.name)
    // File times are coarser than the clock.
    if ((await stat(file)).mtimeMs < since - 2_000) continue
    const before = (await readFile(file)).toString("latin1")
    const after = values.reduce(
      (text, value) => text.replaceAll(Buffer.from(value).toString("latin1"), MASK),
      before,
    )
    if (after !== before) await writeFile(file, after, "latin1")
  }
}

function alive(pid: number) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM"
  }
}
