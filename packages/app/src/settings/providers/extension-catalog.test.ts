import { expect, test } from "bun:test"
import type { PluginInfo } from "@opencode/client/promise"
import { bundledResources, installedExtensions } from "./extension-catalog"

const bundle: PluginInfo = {
  id: "extras",
  source: { type: "local", path: "D:\\Tools\\Extras" },
  features: {},
  state: { status: "active" },
  experimental: { bundle: { skills: ["review"], mcps: ["helper"], files: [], hooks: [] } },
}

test("only the exact manifest skill path is hidden, not a project or virtual skill with the same name", () => {
  const resources = bundledResources([bundle])
  expect(resources.standalone({ path: "d:/tools/extras/skills/review/SKILL.md" })).toBe(false)
  expect(resources.standalone({ path: "D:\\project\\skills\\review\\SKILL.md" })).toBe(true)
  expect(resources.standalone({ path: "skill://review/SKILL.md" })).toBe(true)
  expect(resources.standaloneMcp({ experimental: { pluginID: "extras" } })).toBe(false)
  expect(resources.standaloneMcp({ experimental: { pluginID: "other" } })).toBe(true)
  expect(resources.standaloneMcp({})).toBe(true)
  const failed = bundledResources([{ ...bundle, state: { status: "failed", error: "invalid" } }])
  expect(failed.portable).toEqual([])
  expect(failed.standaloneMcp({ experimental: { pluginID: "extras" } })).toBe(true)
})

test("only installed extensions appear, once per id even when the desktop and server both report one", () => {
  const mixed: PluginInfo = {
    id: "mixed",
    source: { type: "package", target: "@user/mixed" },
    features: { server: true, gui: true },
    state: { status: "active" },
  }

  const entries = installedExtensions(
    [bundle, mixed, { ...mixed, id: "internal", source: { type: "builtin" } }, { ...mixed, id: "runtime", source: { type: "sdk" } }],
    ["mixed", "extras", "internal", "desktop-only"],
  )

  expect([...entries.keys()]).toEqual(["mixed", "desktop-only"])
  expect(entries.get("mixed")).toEqual(mixed)
})
