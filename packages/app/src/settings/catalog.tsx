import { Icon } from "@opencode/ui/icon"
import { createEffect, createSignal, For, onCleanup, Show, type JSX } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { SettingsList } from "./list"

/** Drill into a single item within the current settings panel, keeping the list mounted for return. */
export function SettingsCatalog<T>(props: {
  items: readonly T[]
  label: (item: T) => string
  icon: "extensions" | "cube"
  tools?: JSX.Element
  empty?: JSX.Element
  status?: (item: T) => JSX.Element
  action?: (item: T) => JSX.Element
  children: (item: T) => JSX.Element
}) {
  const language = useLanguage()
  const [selection, select] = createSignal<{ item: T; trigger: HTMLButtonElement; panel: HTMLElement; top: number }>()

  const open = (item: T, trigger: HTMLButtonElement) => {
    const panel = trigger.closest<HTMLElement>(".settings-panel")!
    select({ item, trigger, panel, top: panel.scrollTop })
    panel.scrollTo(0, 0)
  }

  const back = () => {
    const previous = selection()

    if (!previous) return
    select(undefined)
    queueMicrotask(() => {
      previous.panel.scrollTo(0, previous.top)
      previous.trigger.focus({ preventScroll: true })
    })
  }

  // A switch can move focus to the scrolling panel while it reconnects.
  createEffect(() => {
    const panel = selection()?.panel

    if (!panel) return

    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      event.preventDefault()
      event.stopPropagation()
      back()
    }

    panel.setAttribute("data-owns-escape", "")
    panel.addEventListener("keydown", escape)
    onCleanup(() => {
      panel.removeEventListener("keydown", escape)
      panel.removeAttribute("data-owns-escape")
    })
  })

  return (
    <>
      <div hidden={!!selection()}>
        {props.tools}
        <SettingsList variant="catalog">
          <For each={props.items} fallback={props.empty}>
            {(item) => (
              <div class="settings-extension-row settings-catalog-entry">
                <button type="button" onClick={(event) => open(item, event.currentTarget)}>
                  <Icon name={props.icon} class="shrink-0 text-v2-icon-icon-muted" />
                  <bdi dir="ltr" class="min-w-0 flex-1 truncate">
                    {props.label(item)}
                  </bdi>
                  {props.status?.(item)}
                  <Icon name="chevron-right" class="shrink-0 text-v2-icon-icon-muted rtl:rotate-180" />
                </button>
                {props.action?.(item)}
              </div>
            )}
          </For>
        </SettingsList>
      </div>
      <Show when={selection()} keyed>
        {(selected) => (
          <section class="settings-catalog-detail">
            <div class="flex min-w-0 items-center gap-3">
              <button
                type="button"
                class="settings-back"
                ref={(button) => queueMicrotask(() => button.focus({ preventScroll: true }))}
                onClick={back}
              >
                <Icon name="arrow-left" class="settings-back-icon" />
                {language.t("common.goBack")}
              </button>
              <h3 class="min-w-0 break-all font-medium">
                <bdi dir="ltr">{props.label(selected.item)}</bdi>
              </h3>
            </div>
            {props.children(selected.item)}
          </section>
        )}
      </Show>
    </>
  )
}
