import { expect, test } from "bun:test"
import type { PluginInfo } from "@opencode/client/promise"
import { bundledResources, extensionCatalog, extensionSettings, groups } from "./extension-catalog"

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
  expect(resources.mcps.has("helper")).toBe(true)
  const failed = bundledResources([{ ...bundle, state: { status: "failed", error: "invalid" } }])
  expect(failed.portable).toEqual([])
  expect(failed.mcps.size).toBe(0)
})

test("server, config and desktop entries form one row, excluding guarded IDs and bundles", () => {
  const plugin: PluginInfo = {
    id: "mixed",
    source: { type: "package", target: "@user/mixed" },
    features: { server: true, gui: true },
    state: { status: "active" },
  }

  const catalog = extensionCatalog(
    [bundle, plugin, { ...plugin, id: "opencode.provider.opencode" }],
    {
      mixed: { enabled: true },
      "opencode.tool.edit": { enabled: false },
      "opencode.config.policy": { enabled: false },
    },
    ["mixed"],
  )

  expect(catalog.rows.get("interface")).toEqual(["mixed"])
  expect(extensionCatalog([bundle], { extras: {} }, ["extras"]).rows.get("interface")).toBeUndefined()
  expect(catalog.rows.get("tools")).toEqual(["opencode.tool.edit"])
  expect([...catalog.rows.values()].flat().sort()).toEqual([
    "blackbean.danger-confirm",
    "blackbean.notify",
    "mixed",
    "opencode.tool.edit",
  ])
})

test("classifies kernel capabilities once and keeps mixed GUI entries in interface", () => {
  const mixed: PluginInfo = {
    id: "opencode.goal",
    source: { type: "package", target: "@user/goal" },
    features: { server: true, gui: true },
    state: { status: "active" },
  }

  const catalog = extensionCatalog([mixed], {
    "opencode.tool.input.repair": {},
    "opencode.tool.read": {},
    "opencode.provider.openai": {},
    "blackbean.notify": {},
    "opencode.prompt.identity": {},
    "opencode.home-memory": {},
    "opencode.plan": {},
  }, [])

  expect(catalog.rows.get("interface")).toEqual(["opencode.goal"])
  expect(groups).toEqual(["agentLoop", "models", "context", "memory", "tools", "planning", "security", "scheduling"])
  expect(catalog.rows.get("agentLoop")).toEqual(["opencode.tool.input.repair"])
  expect(catalog.rows.get("models")).toEqual(["opencode.provider.openai"])
  expect(catalog.rows.get("context")).toEqual(["opencode.prompt.identity"])
  expect(catalog.rows.get("memory")).toEqual(["opencode.home-memory"])
  expect(catalog.rows.get("tools")).toEqual(["opencode.tool.read"])
  expect(catalog.rows.get("planning")).toEqual(["opencode.plan"])
  expect(catalog.rows.get("security")).toEqual(["blackbean.danger-confirm"])
  expect(catalog.rows.get("scheduling")).toEqual(["blackbean.notify"])
})

test("only global documents restore disabled rows and notification destinations, merging by field", () => {
  const settings = extensionSettings([
    { type: "directory", path: "/home/me/.blackbean", experimental: { global: true } },
    {
      type: "document",
      path: "/home/me/.blackbean/opencode.json",
      info: { experimental: { extensions: { "blackbean.notify": { url: "https://example.org" } } } },
    },
    {
      type: "document",
      path: "/home/me/.blackbean/opencode.jsonc",
      info: { experimental: { extensions: { "blackbean.notify": { enabled: false } } } },
    },
    {
      type: "document",
      path: "/project/opencode.json",
      info: { experimental: { extensions: { "blackbean.notify": { enabled: true } } } },
    },
  ])

  expect(settings).toEqual({ "blackbean.notify": { enabled: false, url: "https://example.org" } })
})
