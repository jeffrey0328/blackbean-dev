import type { PluginInfo } from "@opencode/client"
import { pluginLabel } from "@/providers/catalog/plugin"
import { SettingsCatalog } from "@/settings/catalog"
import type { PluginInventory } from "@/settings/providers/plugin-inventory"
import { PortableDetail } from "./portable-detail"

export function PortablePlugins(props: {
  plugins: readonly PluginInfo[]
  inventory: PluginInventory
  directory?: string
}) {
  return (
    <SettingsCatalog items={props.plugins} label={pluginLabel} icon="cube">
      {(plugin) => <PortableDetail plugin={plugin} inventory={props.inventory} directory={props.directory} />}
    </SettingsCatalog>
  )
}
