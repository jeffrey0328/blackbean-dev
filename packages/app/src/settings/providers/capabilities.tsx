import { Command, MenuItem, Page } from "@opencode/plugin/gui"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Icon } from "@opencode/ui/icon"
import { Switch } from "@opencode/ui/switch"
import { createMemo, For, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { createDesktopPluginRows, PluginUpdateButton } from "@/runtime/plugin/extension-plugins"
import { usePluginHost } from "@/runtime/plugin/host"
import { createPageVisibility } from "@/runtime/plugin/page-visibility"
import { useServerSDK } from "@/runtime/server/client"
import { ServerConnection } from "@/runtime/server/registry"
import { SettingsList } from "@/settings/list"
import { SettingsRow } from "@/settings/row"
import { useSettingsSurface } from "@/settings/surface"
import { installedExtensions } from "./extension-catalog"
import type { PluginInventory } from "./plugin-inventory"

export function ExtensionCapabilities(props: { inventory: PluginInventory }) {
  const language = useLanguage()
  const dialog = useDialog()
  const surface = useSettingsSurface()
  const host = usePluginHost()
  const sdk = useServerSDK()
  const inventory = props.inventory
  const updates = inventory.updates
  const visibility = createPageVisibility()

  const desktop =
    usePlatform().plugins && ServerConnection.builtin(sdk.server)
      ? createDesktopPluginRows({
          get plugins() {
            return inventory.list()
          },
          updates,
        })
      : undefined

  const entries = createMemo(() => installedExtensions(inventory.list(), desktop?.unnamed() ?? []))
  const ids = createMemo(() => [...entries().keys()].sort())

  const inspect = (id: string) => {
    const plugin = () => entries().get(id)
    const source = () => plugin()?.source

    const location = () => {
      const origin = source()

      if (origin?.type === "local") return origin.path

      if (origin?.type === "package") return origin.target
    }

    const pages = () => desktop && host.items(Page).filter((item) => item.plugin === id)
    const menus = () => desktop && host.items(MenuItem).filter((item) => item.plugin === id)

    const features = () => {
      const titles = new Set([
        ...(pages() ?? []).map((item) => item.value.title),
        ...(menus() ?? []).map((item) => item.value.title),
        ...(desktop ? host.items(Command).flatMap((item) => (item.plugin === id ? [item.value.title] : [])) : []),
      ])

      const parts = plugin()?.features

      if (parts?.gui && !titles.size) titles.add(language.t("settings.capabilities.gui"))

      if (parts?.server) titles.add(language.t("settings.plugins.part.server"))

      if (parts?.tui) titles.add(language.t("settings.plugins.part.tui"))

      return [...titles]
    }

    return (
      <Dialog size="large" fit>
        <DialogHeader>
          <DialogTitleGroup title={id} />
        </DialogHeader>
        <DialogBody class="min-h-0 overflow-y-auto" data-scrollable>
          <div class="flex min-w-0 flex-col gap-4 px-4 pb-4">
            <Show when={features().length}>
              <section class="flex flex-col gap-1">
                <h3 class="text-13-medium">{language.t("settings.capabilities.features")}</h3>
                <For each={features()}>{(title) => <div class="break-words text-13-regular">{title}</div>}</For>
              </section>
            </Show>
            <Show when={desktop && desktop.kind(id) && desktop}>
              {(manager) =>
                manager().row({
                  id,
                  name: language.t("settings.capabilities.gui"),
                  get plugin() {
                    return plugin()
                  },
                })
              }
            </Show>
            <Show when={pages()?.length || menus()?.some((item) => item.value.menu === "session.panel")}>
              <SettingsRow title={language.t("settings.capabilities.show")} description={language.t("settings.interfacePages.description")}>
                <Switch
                  hideLabel
                  checked={visibility.visiblePlugin(id)}
                  onChange={(checked) => visibility.setPluginVisible(id, checked)}
                >
                  {language.t("settings.capabilities.show")}
                </Switch>
              </SettingsRow>
            </Show>
            <For each={desktop ? surface.plugins.pages().filter((item) => item.plugin === id) : []}>
              {(item) => (
                <Button
                  variant="neutral"
                  onClick={() => {
                    dialog.close()
                    surface.select(item.value.id)
                  }}
                >
                  {item.value.title}
                </Button>
              )}
            </For>
            <Show when={location()}>
              <section class="flex flex-col gap-1">
                <h3 class="text-13-medium">{language.t("settings.capabilities.source")}</h3>
                <code class="break-all text-12-regular text-v2-text-text-muted" dir="ltr">{location()}</code>
              </section>
            </Show>
          </div>
        </DialogBody>
      </Dialog>
    )
  }

  return (
    <>
      <Show when={ids().some((id) => entries().get(id)?.source.type === "package")}>
        <div class="flex justify-end">
          <Button size="small" variant="ghost-muted" disabled={updates.checking()} onClick={updates.check}>
            {language.t(updates.checking() ? "settings.plugins.checking" : "settings.plugins.check")}
          </Button>
        </div>
      </Show>
      <SettingsList variant="catalog">
        <For each={ids()} fallback={<p class="settings-interface-intro">{language.t("settings.capabilities.empty")}</p>}>
          {(id) => (
            <div class="settings-extension-row">
              <button
                type="button"
                class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-start focus-visible:outline-offset-[-2px]"
                onClick={() => void dialog.push(() => inspect(id))}
              >
                <Icon name="extensions" class="shrink-0 text-v2-icon-icon-muted" />
                <bdi dir="ltr" class="min-w-0 flex-1 truncate">{id}</bdi>
                <Show when={entries().get(id)?.state.status === "failed"}>
                  <span class="settings-server-dialog-error">{language.t("settings.plugins.status.failed")}</span>
                </Show>
                <Icon name="chevron-right" class="shrink-0 text-v2-icon-icon-muted" />
              </button>
              <Show when={entries().get(id)}>{(item) => <PluginUpdateButton plugin={item()} updates={updates} />}</Show>
            </div>
          )}
        </For>
      </SettingsList>
    </>
  )
}
