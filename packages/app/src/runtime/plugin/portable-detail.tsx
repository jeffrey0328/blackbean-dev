import type { PluginInfo } from "@opencode/client"
import { Switch } from "@opencode/ui/switch"
import { For, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useData } from "@/runtime/server/current"
import { useMcpController } from "@/providers/connect/mcp"
import { mcpRowView } from "@/providers/connect/mcp-machine"
import { InventoryReady, type PluginInventory } from "@/settings/providers/plugin-inventory"
import { SettingsList } from "@/settings/list"

const labels = {
  pending: "common.loading",
  disabled: "mcp.status.disabled",
  connected: "mcp.status.connected",
  failed: "mcp.status.failed",
  needs_auth: "mcp.status.needs_auth",
} as const

export function PortableDetail(props: { plugin: PluginInfo; inventory: PluginInventory; directory?: string }) {
  const language = useLanguage()
  const data = useData()
  const mcp = useMcpController(() => props.directory)
  const bundle = () => props.plugin.experimental?.bundle
  const servers = () => data.location.mcp.server.list({ directory: mcp.directory() })

  const event = (value: string) => {
    switch (value) {
      case "SessionStart":
        return language.t("settings.portable.event.sessionStart")
      case "UserPromptSubmit":
        return language.t("settings.portable.event.userPromptSubmit")
      case "PreToolUse":
        return language.t("settings.portable.event.preToolUse")
      case "PostToolUse":
        return language.t("settings.portable.event.postToolUse")
      case "SessionEnd":
        return language.t("settings.portable.event.sessionEnd")
      default:
        return value
    }
  }

  return (
    <Show when={bundle()}>
      {(details) => (
        <>
          <section class="settings-section">
            <h4 class="settings-section-title">{language.t("settings.portable.details.skills")}</h4>
            <SettingsList variant="catalog">
              <For each={details().skills} fallback={language.t("settings.interfacePages.none")}>
                {(name) => <div class="settings-extension-row break-all">{name}</div>}
              </For>
            </SettingsList>
          </section>
          <section class="settings-section">
            <h4 class="settings-section-title">{language.t("settings.portable.details.mcps")}</h4>
            <InventoryReady inventory={props.inventory} resource="mcps">
              <SettingsList variant="catalog">
                <For each={details().mcps} fallback={language.t("settings.interfacePages.none")}>
                  {(name) => {
                    const status = () =>
                      servers()?.find(
                        (item) =>
                          item.name === name && props.plugin.id && item.experimental?.pluginID === props.plugin.id,
                      )?.status.status

                    const row = () => mcpRowView(mcp.state(), name, status())

                    return (
                      <div class="settings-extension-row">
                        <span class="settings-extension-name min-w-0 flex-1 break-all">{name}</span>
                        <Show when={status()} fallback={language.t("session.summary.mcp.unavailable", { name })}>
                          {(current) => (
                            <>
                              <span class="text-v2-text-text-muted">
                                {language.t(labels[row().busy ? "pending" : current()])}
                              </span>
                              <Switch
                                checked={current() !== "disabled"}
                                disabled={row().pending}
                                hideLabel
                                onChange={(enabled) =>
                                  mcp.dispatch({ type: "toggle.requested", name, enabled, status: current() })
                                }
                              >
                                {name}
                              </Switch>
                            </>
                          )}
                        </Show>
                      </div>
                    )
                  }}
                </For>
              </SettingsList>
            </InventoryReady>
          </section>
          <Show when={details().hooks.length}>
            <section class="settings-section">
              <h4 class="settings-section-title">{language.t("settings.portable.details.hooks")}</h4>
              <For each={details().hooks}>
                {(hook) => (
                  <div class="flex min-w-0 flex-col gap-1 py-2">
                    <div>{event(hook.event)}</div>
                    <div class="text-v2-text-text-muted">{language.t("settings.portable.details.command")}</div>
                    <code class="block whitespace-pre-wrap break-all text-13-regular" dir="ltr">
                      {hook.command.map((arg) => JSON.stringify(arg)).join(" ")}
                    </code>
                    <Show
                      when={hook.matcher}
                      fallback={
                        <Show when={hook.event === "PreToolUse" || hook.event === "PostToolUse"}>
                          <div>{language.t("settings.portable.details.allTools")}</div>
                        </Show>
                      }
                    >
                      {(matcher) => (
                        <div>
                          {language.t("settings.portable.details.matcher")}{" "}
                          <code class="break-all" dir="ltr">
                            {matcher()}
                          </code>
                        </div>
                      )}
                    </Show>
                  </div>
                )}
              </For>
            </section>
          </Show>
          <Show when={details().files.length}>
            <section class="settings-section">
              <h4 class="settings-section-title mb-1">{language.t("settings.portable.details.files")}</h4>
              <For each={details().files}>
                {(file) => (
                  <code class="block break-all" dir="ltr">
                    {file}
                  </code>
                )}
              </For>
            </section>
          </Show>
        </>
      )}
    </Show>
  )
}
