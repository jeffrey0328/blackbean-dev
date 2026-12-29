// Run from packages/core: bun ../../.stride/122/check.ts
// Drives the real `claude` through the product's launch options against a local stand-in relay.
// Everything is fake and lives in a temp folder; the real Claude login is never read.
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { ClaudeIO } from "../../packages/core/src/plugin/provider/claude-agent/claude/io"
import { ClaudeQueryOptions } from "../../packages/core/src/plugin/provider/claude-agent/claude/query-options"
import { ClaudeSDK } from "../../packages/core/src/plugin/provider/claude-agent/claude/sdk"

const found =
  process.env.OPENCODE_CLAUDE_PATH ??
  path.join(process.env.APPDATA ?? "", "npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe")
const executable = (await Bun.file(found).exists()) ? found : Bun.which("claude")
if (!executable) throw new Error("claude not found")

const hits: { from: string; token: string | null; model: string }[] = []
const relay = (from: string) =>
  Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      if (new URL(request.url).pathname === "/v1/messages") {
        const body = (await request.json()) as { model: string }
        hits.push({ from, token: request.headers.get("authorization"), model: body.model })
      }
      return Response.json(
        { type: "error", error: { type: "invalid_request_error", message: "REACHED_RELAY" } },
        { status: 400 },
      )
    },
  })
const fromSettings = relay("settings")
const fromConfig = relay("config")
const dir = await mkdtemp(path.join(os.tmpdir(), "claude-env-check-"))
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ANTHROPIC|CLAUDE)/i.test(key)))
const io = { ...ClaudeIO.real, env: () => ({ ...env, CLAUDE_CONFIG_DIR: dir }) }

async function send(connection: Record<string, string>) {
  hits.length = 0
  const { query } = await ClaudeSDK.load()
  const options = ClaudeQueryOptions.base({ executable: executable!, io, connection })
  try {
    for await (const message of query({ prompt: "hi", options: { ...options, model: "opus", persistSession: false } })) {
      if (message.type === "result") break
    }
  } catch {
    // The stand-in always answers with an error; only where the request went matters.
  }
  return hits[0]
}

const failures: string[] = []
const expect = (name: string, ok: boolean) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`)
  if (!ok) failures.push(name)
}

await Bun.write(
  path.join(dir, "settings.json"),
  JSON.stringify({
    theme: "dark",
    env: {
      ANTHROPIC_BASE_URL: fromSettings.url.origin,
      ANTHROPIC_AUTH_TOKEN: "fake-settings-token",
      ANTHROPIC_DEFAULT_OPUS_MODEL: "claude-check-model",
    },
  }),
)

const plain = await send(ClaudeQueryOptions.launchEnv({}, io))
expect("request reaches the address in settings.json", plain?.from === "settings")
expect("uses the key in settings.json", plain?.token === "Bearer fake-settings-token")
expect("uses the model name mapping in settings.json", plain?.model === "claude-check-model")

const own = await send(
  ClaudeQueryOptions.launchEnv(
    { ANTHROPIC_BASE_URL: fromConfig.url.origin, ANTHROPIC_AUTH_TOKEN: "fake-config-token" },
    io,
  ),
)
expect("app config wins over settings.json", own?.from === "config" && own.token === "Bearer fake-config-token")

const addressOnly = ClaudeQueryOptions.launchEnv({ ANTHROPIC_BASE_URL: fromConfig.url.origin }, io)
expect("settings key is not sent to another address", addressOnly.ANTHROPIC_AUTH_TOKEN === undefined)

await Bun.write(path.join(dir, "settings.json"), "{ not json")
expect("broken settings.json changes nothing", Object.keys(ClaudeQueryOptions.launchEnv({}, io)).length === 0)

fromSettings.stop(true)
fromConfig.stop(true)
await rm(dir, { recursive: true, force: true })
process.exit(failures.length === 0 ? 0 : 1)
