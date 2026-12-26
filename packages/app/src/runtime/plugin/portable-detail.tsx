import type { PluginInfo } from "@opencode/client"
import { Icon } from "@opencode/ui/icon"
import { createSignal, createUniqueId, For, Show } from "solid-js"
import { pluginLabel } from "@/providers/catalog/plugin"
import { useLanguage } from "@/runtime/i18n/language"

export function PortableDetail(props: { plugin: PluginInfo }) {
  const language = useLanguage()
  const [open, setOpen] = createSignal(false)
  const id = createUniqueId()
  const bundle = () => props.plugin.experimental?.bundle

  const event = (value: string) => {
    switch (value) {
      case "SessionStart": return language.t("settings.portable.event.sessionStart")
      case "UserPromptSubmit": return language.t("settings.portable.event.userPromptSubmit")
      case "PreToolUse": return language.t("settings.portable.event.preToolUse")
      case "PostToolUse": return language.t("settings.portable.event.postToolUse")
      case "SessionEnd": return language.t("settings.portable.event.sessionEnd")
      default: return value
    }
  }

  return (
    <div class="border-b border-v2-border-border-base last:border-b-0">
      <button
        type="button"
        class="settings-extension-row w-full cursor-pointer text-start focus-visible:outline-offset-[-2px]"
        aria-expanded={open()}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
      >
        <span class="settings-extension-lead">
          <Icon name="cube" class="text-v2-icon-icon-muted shrink-0" />
          <bdi dir="ltr" class="settings-extension-name truncate">{pluginLabel(props.plugin)}</bdi>
        </span>
        <Icon name={open() ? "chevron-down" : "chevron-right"} class="shrink-0 text-v2-icon-icon-muted" />
      </button>
      <div id={id} hidden={!open()} class="pb-4 ps-8 text-12-regular text-v2-text-text-muted">
        <Show when={open() && bundle()}>
          {(details) => (
            <div class="flex min-w-0 flex-col gap-3">
              <Show when={details().skills.length}>
                <section>
                  <div class="font-medium">{language.t("settings.portable.details.skills")}</div>
                  <For each={details().skills}>{(name) => <div class="break-all">{name}</div>}</For>
                </section>
              </Show>
              <Show when={details().mcps.length}>
                <section>
                  <div class="font-medium">{language.t("settings.portable.details.mcps")}</div>
                  <For each={details().mcps}>{(name) => <div class="break-all">{name}</div>}</For>
                </section>
              </Show>
              <Show when={details().hooks.length}>
                <section class="flex flex-col gap-2">
                  <div class="font-medium">{language.t("settings.portable.details.hooks")}</div>
                  <For each={details().hooks}>
                    {(hook) => (
                      <div class="min-w-0">
                        <div>{event(hook.event)}</div>
                        <div>{language.t("settings.portable.details.command")}</div>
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
                              <code class="break-all" dir="ltr">{matcher()}</code>
                            </div>
                          )}
                        </Show>
                      </div>
                    )}
                  </For>
                </section>
              </Show>
              <Show when={details().files.length}>
                <section>
                  <div class="font-medium">{language.t("settings.portable.details.files")}</div>
                  <For each={details().files}>{(file) => <code class="block break-all" dir="ltr">{file}</code>}</For>
                </section>
              </Show>
            </div>
          )}
        </Show>
      </div>
    </div>
  )
}
