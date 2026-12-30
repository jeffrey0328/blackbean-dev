import { describe, expect } from "bun:test"
import { existsSync } from "node:fs"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { Effect, Layer, Queue, Stream } from "effect"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Environment } from "@opencode/core/environment/index"
import { Form } from "@opencode/core/form"
import { Session } from "@opencode/core/session"
import { Tool } from "@opencode/core/tool"
import { SecretTool } from "@opencode/core/tool/plugin/secret"
import type { Context } from "@opencode/plugin/effect/plugin"
import { makeLocationNode } from "@opencode/util/effect/app-node"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { Global } from "@opencode/util/global"
import { tmpdir } from "./fixture/tmpdir"
import { testEffect } from "./lib/effect"
import { permissionLayer } from "./lib/permission"
import { executeTool, registerToolPlugin, toolIdentity, toolNodeReplacements } from "./lib/tool"

const sessionID = Session.ID.make("ses_secret_tool_test")
const form = Layer.mock(Form.Service, {
  ask: () => Effect.succeed({ status: "answered" as const, answer: { s0: "hunter2-secret" } }),
})
const toolNode = makeLocationNode({
  name: "test/secret-tool",
  layer: Layer.empty,
  deps: [Tool.node],
})
const it = testEffect(
  AppNodeBuilder.build(LayerNode.group([Tool.node, toolNode]), [
    ...toolNodeReplacements(permissionLayer({ assert: () => Effect.void })),
    Form.node.replace(form),
  ]),
)

const start = (directory: string) =>
  Effect.gen(function* () {
    const events = yield* Queue.unbounded<{ type: string; data: { sessionID: Session.ID } }>()
    const hooks: unknown[] = []
    yield* registerToolPlugin(
      SecretTool.Plugin,
      { event: { subscribe: () => Stream.fromQueue(events) } as unknown as Context["event"] },
      ((name: string, hook: unknown) =>
        Effect.sync(() => {
          hooks.push(hook)
          return { dispose: Effect.void }
        })) as unknown as Context["tool"]["hook"],
    ).pipe(
      Effect.provide(form),
      Effect.provide(permissionLayer({ assert: () => Effect.void })),
      Effect.provide(
        Layer.succeed(
          Environment.Service,
          Environment.make(Environment.localID, Environment.makeMemoryDriver(), { local: true }),
        ),
      ),
      Effect.provide(Global.layerWith({ tmp: path.join(directory, "tmp"), data: path.join(directory, "data") })),
    )
    return events
  })

const gone = (file: string) =>
  Effect.gen(function* () {
    const deadline = Date.now() + 5_000
    while (existsSync(file) && Date.now() < deadline) yield* Effect.sleep("5 millis")
    return !existsSync(file)
  })

describe("SecretTool", () => {
  for (const type of ["session.execution.succeeded", "session.execution.failed", "session.execution.interrupted"])
  it.live(`removes the files and masks captured output on ${type}`, () =>
    Effect.gen(function* () {
      const tmp = yield* Effect.acquireRelease(
        Effect.promise(() => tmpdir()),
        (dir) => Effect.promise(() => dir[Symbol.asyncDispose]()),
      )
      const events = yield* start(tmp.path)
      const result = yield* executeTool(yield* Tool.Service, {
        sessionID,
        ...toolIdentity,
        call: {
          type: "tool-call",
          id: "call-secret",
          name: SecretTool.name,
          input: { secrets: [{ name: "token", label: "Token" }] },
        },
      })
      const file = (result.output as typeof SecretTool.Output.Type).files[0].path
      expect(yield* Effect.promise(() => readFile(file, "utf8"))).toBe("hunter2-secret")
      expect(JSON.stringify(result)).not.toContain("hunter2-secret")

      const capture = path.join(tmp.path, "data", "shell", "global", "sh_test.out")
      yield* Effect.promise(async () => {
        await mkdir(path.dirname(capture), { recursive: true })
        await writeFile(capture, "值 hunter2-secret\n")
      })
      yield* Queue.offer(events, { type, data: { sessionID } })

      expect(yield* gone(file)).toBe(true)
      const deadline = Date.now() + 5_000
      while ((yield* Effect.promise(() => readFile(capture, "utf8"))).includes("hunter2") && Date.now() < deadline)
        yield* Effect.sleep("5 millis")
      expect(yield* Effect.promise(() => readFile(capture, "utf8"))).toBe("值 [secret]\n")
    }),
  )

  it.live("removes what a dead server left behind", () =>
    Effect.gen(function* () {
      const tmp = yield* Effect.acquireRelease(
        Effect.promise(() => tmpdir()),
        (dir) => Effect.promise(() => dir[Symbol.asyncDispose]()),
      )
      const root = path.join(tmp.path, "tmp", "secrets")
      // No process can have this ID.
      const left = path.join(root, "999999999", "ses_old", "token")
      const running = path.join(root, String(process.pid), "ses_other", "token")
      yield* Effect.promise(async () => {
        for (const file of [left, running]) {
          await mkdir(path.dirname(file), { recursive: true })
          await writeFile(file, "old")
        }
      })

      yield* start(tmp.path)

      expect(existsSync(left)).toBe(false)
      expect(existsSync(running)).toBe(true)
    }),
  )
})
