import type { PluginInfo } from "@opencode/client"
import { For } from "solid-js"
import { SettingsList } from "@/settings/list"
import { PortableDetail } from "./portable-detail"

export function PortablePlugins(props: { plugins: readonly PluginInfo[] }) {
  return (
    <SettingsList variant="catalog">
      <For each={props.plugins}>{(plugin) => <PortableDetail plugin={plugin} />}</For>
    </SettingsList>
  )
}
