import type { ConfigEntry, PluginInfo, SkillInfo } from "@opencode/client/promise"

// Compare paths using the server's filesystem conventions, including when the client runs on another OS.
function normalized(path: string) {
  const value = path.replaceAll("\\", "/").replace(/\/$/, "")

  return /^(?:[A-Za-z]:\/|\/\/)/.test(value) ? value.toLowerCase() : value
}

export function bundledResources(plugins: readonly PluginInfo[]) {
  const skills = new Set<string>()
  const mcps = new Set<string>()
  const portable = plugins.filter((plugin) => plugin.state.status === "active" && plugin.experimental?.bundle)

  for (const plugin of portable) {
    const bundle = plugin.experimental?.bundle

    if (!bundle) continue

    for (const name of bundle.mcps) mcps.add(name)

    // Portable manifests load skills from one folder below <plugin>/skills. A name alone can also
    // refer to a standalone project skill or a Console skill that won discovery.
    if (plugin.source.type !== "local") continue
    const root = normalized(plugin.source.path)

    for (const name of bundle.skills) skills.add(normalized(`${root}/skills/${name}/SKILL.md`))
  }

  return { portable, mcps, standalone: (skill: Pick<SkillInfo, "path">) => !skills.has(normalized(skill.path)) }
}

export type ExtensionSettings = Record<string, { enabled?: boolean; url?: string }>

export function extensionSettings(entries: readonly ConfigEntry[]) {
  const settings: ExtensionSettings = {}
  const root = entries.find((entry) => entry.type === "directory" && entry.experimental?.global)

  if (root?.type !== "directory") return settings
  const directory = normalized(root.path)

  for (const entry of entries) {
    if (entry.type !== "document" || !entry.path) continue
    const path = normalized(entry.path)

    if (path.slice(0, path.lastIndexOf("/")) !== directory) continue

    for (const [id, value] of Object.entries(entry.info.experimental?.extensions ?? {}))
      settings[id] = { ...settings[id], ...value }
  }

  return settings
}

export const groups = [
  "agentLoop",
  "models",
  "context",
  "memory",
  "tools",
  "planning",
  "security",
  "scheduling",
] as const

type Group = (typeof groups)[number]

function group(id: string): Group {
  if (id === confirmID || id.includes("permission") || id.includes("policy")) return "security"

  if (id === "opencode.tool.session-watch" || id === "opencode.tool.session-interrupt") return "scheduling"

  if (id === notifyID || id.includes("automation") || id.includes("notify")) return "scheduling"

  if (id === "opencode.plan" || id === "opencode.goal" || id === "opencode.tool.todo") return "planning"

  if (id.includes("memory") || id.includes("session-search")) return "memory"

  if (id.startsWith("opencode.prompt.") || id.includes("instruction") || id.includes("compaction") || id.includes("reference"))
    return "context"

  if (id.includes("provider") || id.includes("model") || id.includes("credential") || id.includes("auth")) return "models"

  if (id === "opencode.tool.input.repair" || id === "opencode.agent" || id === "opencode.config.agent" || id === "opencode.warming")
    return "agentLoop"

  return "tools"
}

const guarded = new Set(["opencode.provider.opencode", "opencode.config.policy"])

export const confirmID = "blackbean.danger-confirm"

export const notifyID = "blackbean.notify"

export function extensionCatalog(
  plugins: readonly PluginInfo[],
  settings: ExtensionSettings,
  desktop: readonly string[],
) {
  const excluded = new Set(guarded)
  const registry = new Map<string, PluginInfo>()
  const updates = new Map<string, PluginInfo>()

  for (const plugin of plugins) {
    if (plugin.experimental?.bundle) {
      if (plugin.id) excluded.add(plugin.id)

      continue
    }

    if (plugin.id) registry.set(plugin.id, plugin)
    else if (plugin.source.type === "package") updates.set(plugin.source.target, plugin)
  }

  const ids = new Set([confirmID, notifyID, ...registry.keys(), ...Object.keys(settings), ...desktop])
  const gui = new Set(desktop)

  const rows = Map.groupBy([...ids].filter((id) => !excluded.has(id)).sort(), (id) =>
    gui.has(id) || registry.get(id)?.features.gui
      ? "interface"
      : group(id),
  )

  return { registry, rows, updates: [...updates.values()] }
}
