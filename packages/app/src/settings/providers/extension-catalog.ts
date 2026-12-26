import type { McpServer, PluginInfo, SkillInfo } from "@opencode/client/promise"

// Compare paths using the server's filesystem conventions, including when the client runs on another OS.
function normalized(path: string) {
  const value = path.replaceAll("\\", "/").replace(/\/$/, "")

  return /^(?:[A-Za-z]:\/|\/\/)/.test(value) ? value.toLowerCase() : value
}

export function bundledResources(plugins: readonly PluginInfo[]) {
  const skills = new Set<string>()
  const owners = new Set<string>()
  const portable = plugins.filter((plugin) => plugin.state.status === "active" && plugin.experimental?.bundle)

  for (const plugin of portable) {
    const bundle = plugin.experimental?.bundle

    if (!bundle) continue

    if (plugin.id) owners.add(plugin.id)

    // Portable manifests load skills from one folder below <plugin>/skills. A name alone can also
    // refer to a standalone project skill or a Console skill that won discovery.
    if (plugin.source.type !== "local") continue
    const root = normalized(plugin.source.path)

    for (const name of bundle.skills) skills.add(normalized(`${root}/skills/${name}/SKILL.md`))
  }

  return {
    portable,
    standaloneMcp: (server: Pick<McpServer, "experimental">) => !owners.has(server.experimental?.pluginID ?? ""),
    standalone: (skill: Pick<SkillInfo, "path">) => !skills.has(normalized(skill.path)),
  }
}

/** A desktop bundle can be known to the window before the server finishes reporting it. */
export function installedExtensions(plugins: readonly PluginInfo[], desktop: readonly string[]) {
  const entries = new Map<string, PluginInfo | undefined>()
  const excluded = new Set<string>()

  for (const plugin of plugins) {
    const source = plugin.source

    if (plugin.experimental?.bundle || (source.type !== "local" && source.type !== "package")) {
      if (plugin.id) excluded.add(plugin.id)
      continue
    }

    entries.set(plugin.id ?? (source.type === "local" ? source.path : source.target), plugin)
  }

  for (const id of desktop) {
    if (!entries.has(id) && !excluded.has(id)) entries.set(id, undefined)
  }

  return entries
}
