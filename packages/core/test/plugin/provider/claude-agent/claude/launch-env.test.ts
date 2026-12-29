import { describe, expect, test } from "bun:test"
import { writeFile } from "node:fs/promises"
import path from "node:path"
import { ClaudeIO } from "@opencode/core/plugin/provider/claude-agent/claude/io"
import { ClaudeQueryOptions } from "@opencode/core/plugin/provider/claude-agent/claude/query-options"
import { tmpdir } from "../../../../fixture/tmpdir"
import { FakeClaude } from "../lib/fake-claude"
import { FakeIO } from "../lib/fake-io"

const claude = FakeClaude.make([])

function writeSettings(dir: string, text: string) {
  return writeFile(path.join(dir, "settings.json"), text)
}

describe("settings.json env", () => {
  test("reads the string values in env", async () => {
    await using dir = await tmpdir()
    await writeSettings(
      dir.path,
      JSON.stringify({ theme: "dark", env: { ANTHROPIC_BASE_URL: "https://relay.test", MODEL: "m", COUNT: 1 } }),
    )
    expect(ClaudeIO.real.settingsEnv(dir.path)).toEqual({ ANTHROPIC_BASE_URL: "https://relay.test", MODEL: "m" })
  })

  test("is empty without a settings file", async () => {
    await using dir = await tmpdir()
    expect(ClaudeIO.real.settingsEnv(dir.path)).toEqual({})
  })

  test("is empty when settings.json does not parse", async () => {
    await using dir = await tmpdir()
    await writeSettings(dir.path, "{ not json")
    expect(ClaudeIO.real.settingsEnv(dir.path)).toEqual({})
  })

  test("reads a file that starts with a byte order mark", async () => {
    await using dir = await tmpdir()
    await writeSettings(dir.path, `\uFEFF${JSON.stringify({ env: { MODEL: "m" } })}`)
    expect(ClaudeIO.real.settingsEnv(dir.path)).toEqual({ MODEL: "m" })
  })
})

describe("launch env", () => {
  test("takes the folder from CLAUDE_CONFIG_DIR and never passes that variable on", async () => {
    await using dir = await tmpdir()
    await writeSettings(dir.path, JSON.stringify({ env: { CLAUDE_CONFIG_DIR: "/elsewhere", MODEL: "m" } }))
    const io = { ...ClaudeIO.real, env: () => ({ CLAUDE_CONFIG_DIR: dir.path }) }
    expect(ClaudeQueryOptions.launchEnv({}, io)).toEqual({ MODEL: "m" })
  })

  test("takes the folder from the connection before CLAUDE_CONFIG_DIR", async () => {
    await using own = await tmpdir()
    await using other = await tmpdir()
    await writeSettings(own.path, JSON.stringify({ env: { MODEL: "own" } }))
    await writeSettings(other.path, JSON.stringify({ env: { MODEL: "other" } }))
    const io = { ...ClaudeIO.real, env: () => ({ CLAUDE_CONFIG_DIR: own.path }) }
    expect(ClaudeQueryOptions.launchEnv({ CLAUDE_CONFIG_DIR: other.path }, io)).toEqual({
      CLAUDE_CONFIG_DIR: other.path,
      MODEL: "other",
    })
  })

  test("the connection overrides settings", () => {
    const io = FakeIO.make({ claude, settings: { MODEL: "file", ANTHROPIC_AUTH_TOKEN: "file-token" } })
    expect(ClaudeQueryOptions.launchEnv({ MODEL: "app" }, io)).toEqual({
      MODEL: "app",
      ANTHROPIC_AUTH_TOKEN: "file-token",
    })
  })

  test("settings override the system environment", () => {
    const io = FakeIO.make({ claude, env: { MODEL: "system" }, settings: { MODEL: "file" } })
    const options = ClaudeQueryOptions.base({
      executable: FakeIO.EXECUTABLE,
      io,
      connection: ClaudeQueryOptions.launchEnv({}, io),
    })
    expect(options.env?.MODEL).toBe("file")
  })

  const relay = {
    env: {
      ANTHROPIC_API_KEY: "system-key",
      ANTHROPIC_SMALL_FAST_MODEL: "system-model",
      CLAUDE_CODE_USE_BEDROCK: "1",
      HTTPS_PROXY: "http://system-proxy.test",
    },
    settings: {
      ANTHROPIC_BASE_URL: "https://file.test",
      ANTHROPIC_DEFAULT_OPUS_MODEL: "file-model",
      CLAUDE_CODE_USE_VERTEX: "1",
      MODEL: "m",
    },
  }

  test("an account connection drops the relay and its model names from the system and settings", () => {
    const io = FakeIO.make({ claude, ...relay })
    const options = ClaudeQueryOptions.base({
      executable: FakeIO.EXECUTABLE,
      io,
      connection: ClaudeQueryOptions.launchEnv({}, io, "account"),
    })
    expect(options.env).toMatchObject({ HTTPS_PROXY: "http://system-proxy.test", MODEL: "m" })
    expect(
      Object.entries(options.env ?? {}).flatMap(([key, value]) =>
        value !== undefined && (key.startsWith("ANTHROPIC_") || key.startsWith("CLAUDE_CODE_USE_")) ? [key] : [],
      ),
    ).toEqual([])
  })

  test("a settings connection takes the relay from settings.json alone", () => {
    const io = FakeIO.make({ claude, ...relay })
    expect(ClaudeQueryOptions.launchEnv({}, io, "settings")).toEqual({
      ...relay.settings,
      ANTHROPIC_API_KEY: undefined,
      ANTHROPIC_SMALL_FAST_MODEL: undefined,
      CLAUDE_CODE_USE_BEDROCK: undefined,
    })
  })

  test("a connection address drops the settings address, key and token", () => {
    const io = FakeIO.make({
      claude,
      settings: { ANTHROPIC_BASE_URL: "https://file.test", ANTHROPIC_AUTH_TOKEN: "file-token", MODEL: "m" },
    })
    expect(ClaudeQueryOptions.launchEnv({ ANTHROPIC_BASE_URL: "https://app.test" }, io)).toEqual({
      ANTHROPIC_BASE_URL: "https://app.test",
      MODEL: "m",
    })
  })

  test("a connection API key drops the settings address and token", () => {
    const io = FakeIO.make({
      claude,
      settings: { ANTHROPIC_BASE_URL: "https://file.test", ANTHROPIC_AUTH_TOKEN: "file-token", MODEL: "m" },
    })
    expect(ClaudeQueryOptions.launchEnv({ ANTHROPIC_API_KEY: "app-key" }, io)).toEqual({
      ANTHROPIC_API_KEY: "app-key",
      MODEL: "m",
    })
  })
})
