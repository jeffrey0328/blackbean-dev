// Run from packages/core: bun ../../.stride/123/check.ts
// Checks which credentials each connection mode hands to `claude`, with fake values only.
import os from "node:os"
import { ClaudeIO } from "../../packages/core/src/plugin/provider/claude-agent/claude/io"
import { ClaudeQueryOptions } from "../../packages/core/src/plugin/provider/claude-agent/claude/query-options"

const system = {
  ANTHROPIC_BASE_URL: "http://system.invalid",
  ANTHROPIC_AUTH_TOKEN: "fake-system-token",
  ANTHROPIC_DEFAULT_OPUS_MODEL: "system-model",
  CLAUDE_CONFIG_DIR: os.tmpdir(),
}
const settings = {
  ANTHROPIC_BASE_URL: "http://settings.invalid",
  ANTHROPIC_AUTH_TOKEN: "fake-settings-token",
  ANTHROPIC_DEFAULT_OPUS_MODEL: "settings-model",
  HTTPS_PROXY: "http://proxy.invalid",
}

function launched(mode: "auto" | "account" | "settings", connection: Record<string, string> = {}, file = settings) {
  const io = { ...ClaudeIO.real, env: () => system, settingsEnv: () => file }
  return ClaudeQueryOptions.base({
    executable: "claude",
    io,
    connection: ClaudeQueryOptions.launchEnv(connection, io, mode),
  }).env!
}

const failures: string[] = []
const expect = (name: string, ok: boolean) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`)
  if (!ok) failures.push(name)
}

const auto = launched("auto")
expect("auto uses the settings relay", auto.ANTHROPIC_BASE_URL === settings.ANTHROPIC_BASE_URL)

const account = launched("account")
expect(
  "account drops every relay value",
  account.ANTHROPIC_BASE_URL === undefined &&
    account.ANTHROPIC_AUTH_TOKEN === undefined &&
    account.ANTHROPIC_DEFAULT_OPUS_MODEL === undefined,
)
expect("account keeps the proxy", account.HTTPS_PROXY === settings.HTTPS_PROXY)

const relay = launched("settings")
expect(
  "settings uses the settings relay",
  relay.ANTHROPIC_BASE_URL === settings.ANTHROPIC_BASE_URL &&
    relay.ANTHROPIC_AUTH_TOKEN === settings.ANTHROPIC_AUTH_TOKEN &&
    relay.ANTHROPIC_DEFAULT_OPUS_MODEL === settings.ANTHROPIC_DEFAULT_OPUS_MODEL,
)
const empty = launched("settings", {}, {} as typeof settings)
expect(
  "settings without a relay takes nothing from the system",
  empty.ANTHROPIC_BASE_URL === undefined && empty.ANTHROPIC_AUTH_TOKEN === undefined,
)

for (const mode of ["auto", "account", "settings"] as const) {
  const own = launched(mode, { ANTHROPIC_BASE_URL: "http://config.invalid", ANTHROPIC_API_KEY: "fake-config-key" })
  expect(
    `${mode}: app config wins`,
    own.ANTHROPIC_BASE_URL === "http://config.invalid" && own.ANTHROPIC_API_KEY === "fake-config-key",
  )
  expect(`${mode}: settings key stays off the config address`, own.ANTHROPIC_AUTH_TOKEN !== settings.ANTHROPIC_AUTH_TOKEN)
}

process.exit(failures.length === 0 ? 0 : 1)
