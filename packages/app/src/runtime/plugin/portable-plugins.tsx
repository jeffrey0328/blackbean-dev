import type { PluginInfo } from "@opencode/client"
import { For } from "solid-js"
import { useDialog } from "@opencode/ui/context/dialog"
import { Icon } from "@opencode/ui/icon"
import { SettingsList } from "@/settings/list"
import { pluginLabel } from "@/providers/catalog/plugin"
import { ServerProvider } from "@/runtime/server/current"
import { useServerSDK } from "@/runtime/server/client"
import type { PluginInventory } from "@/settings/providers/plugin-inventory"
import { PortableDetail } from "./portable-detail"

export function PortablePlugins(props: { plugins: readonly PluginInfo[]; inventory: PluginInventory; directory?: string }) {
  const dialog = useDialog()
  const server = useServerSDK()

  return (
    <SettingsList variant="catalog">
      <For each={props.plugins}>
        {(plugin) => (
          <button
            type="button"
            class="settings-extension-row w-full cursor-pointer text-start focus-visible:outline-offset-[-2px]"
            onClick={() => void dialog.push(() => (
              <ServerProvider conn={server.server}>
                <PortableDetail plugin={plugin} inventory={props.inventory} directory={props.directory} />
              </ServerProvider>
            ))}
          >
            <span class="settings-extension-lead">
              <Icon name="cube" class="text-v2-icon-icon-muted shrink-0" />
              <bdi dir="ltr" class="settings-extension-name truncate">{pluginLabel(plugin)}</bdi>
            </span>
            <Icon name="chevron-right" class="shrink-0 text-v2-icon-icon-muted" />
          </button>
        )}
      </For>
    </SettingsList>
  )
}
