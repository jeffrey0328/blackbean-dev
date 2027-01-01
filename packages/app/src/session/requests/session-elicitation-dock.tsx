import { For, Match, Show, Switch as Branch, createMemo, onMount } from "solid-js"
import { createStore } from "solid-js/store"
import { Option, Schema } from "effect"
import type { FormInfo, FormStringField, LocationRef } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { Checkbox } from "@opencode/ui/checkbox"
import { Icon } from "@opencode/ui/icon"
import { IconButton } from "@opencode/ui/icon-button"
import { Select } from "@opencode/ui/select"
import { Switch } from "@opencode/ui/switch"
import { TextInput } from "@opencode/ui/text-input"
import { Tooltip } from "@opencode/ui/tooltip"
import { DockPrompt } from "@opencode/session-ui/dock-prompt"
import { LinkedText } from "@opencode/session-ui/linked-text"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { useServerSDK } from "@/runtime/server/client"
import { useData } from "@/runtime/server/current"
import { useSettings } from "@/settings/model"
import { createElicitationDock } from "./elicitation-controller"
import "./session-elicitation-dock.css"
import "./session-question-dock-windows.css"
import "./question-answer-composer.css"

type Field = FormInfo["fields"][number]

type Dock = ReturnType<typeof createElicitationDock>

const decodeMessage = Schema.decodeUnknownOption(Schema.String)

const inputTypes = {
  email: "email",
  uri: "url",
  date: "text",
  "date-time": "text",
  secret: "password",
} as const satisfies Record<NonNullable<FormStringField["format"]>, string>

export function SessionElicitationDock(props: {
  request: FormInfo & { location?: LocationRef }
  onSubmit: () => void
}) {
  const language = useLanguage()
  const settings = useSettings()

  const dock = createElicitationDock({
    sdk: useServerSDK(),
    forms: useData().session.form,
    language,
    request: () => props.request,
    onSubmit: props.onSubmit,
  })

  const secret = () => props.request.metadata?.kind === "secret"

  const variant = () => {
    if (!secret()) return "classic"

    if (settings.appearance.conversationSidebar()) return "windows"

    if (settings.general.questionComposer()) return "composer"

    return "classic"
  }

  // The windows and composer secret cards send only once every field has a value.
  const incomplete = () =>
    dock.fields().some((field) => {
      if (field.type === "string") return !dock.draft().text[field.key]

      if (field.type === "number" || field.type === "integer") return !dock.draft().number[field.key]

      return false
    })

  const send = () => {
    if (variant() !== "classic" && incomplete()) return
    dock.reply()
  }

  const keys = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return

    if (event.key === "Escape") {
      event.preventDefault()
      dock.dismiss()

      return
    }

    const submits =
      event.metaKey ||
      event.ctrlKey ||
      (event.target instanceof HTMLInputElement && event.target.type === "password" && !event.isComposing)

    if (event.key === "Enter" && submits && !event.altKey) {
      event.preventDefault()
      send()
    }
  }

  const message = () =>
    secret()
      ? language.t("session.secret.description")
      : Option.getOrUndefined(decodeMessage(props.request.metadata?.message))

  return (
    <Branch>
      <Match when={variant() === "windows"}>
        <SecretWindows dock={dock} message={message()} incomplete={incomplete} send={send} keys={keys} />
      </Match>
      <Match when={variant() === "composer"}>
        <SecretComposer dock={dock} message={message()} incomplete={incomplete} send={send} keys={keys} />
      </Match>
      <Match when={variant() === "classic"}>
        <div data-component="session-elicitation-dock">
          <DockPrompt
            kind="question"
            onKeyDown={keys}
            header={
              <>
                <div data-slot="question-header-top">
                  <div data-slot="question-header-title">
                    <bdi>{secret() ? language.t("session.secret.title") : props.request.title}</bdi>
                  </div>
                </div>
                <Show when={message()}>
                  {(text) => (
                    <div data-slot="question-details">
                      <div data-slot="question-text">
                        <bdi>
                          <LinkedText text={text()} />
                        </bdi>
                      </div>
                    </div>
                  )}
                </Show>
              </>
            }
            footer={
              <>
                <Button variant="ghost" size="large" disabled={dock.busy() || dock.offline()} onClick={dock.dismiss}>
                  {language.t("ui.common.dismiss")}
                </Button>
                <div data-slot="question-footer-actions">
                  <Button variant="submit" size="large" disabled={dock.busy() || dock.offline()} onClick={send}>
                    {language.t("ui.common.submit")}
                  </Button>
                </div>
              </>
            }
          >
            <div data-slot="elicitation-fields">
              <For each={dock.fields()}>
                {(field) => (
                  <div data-slot="elicitation-field">
                    <Control field={field} dock={dock} />
                  </div>
                )}
              </For>
            </div>
          </DockPrompt>
        </div>
      </Match>
    </Branch>
  )
}

type SecretProps = {
  dock: Dock
  message: string | undefined
  incomplete: () => boolean
  send: VoidFunction
  keys: (event: KeyboardEvent) => void
}

// The desktop layout: the question card's header, fields and footer. A field's answer sits in the question card's
// "type your own answer" row.
function SecretWindows(props: SecretProps) {
  const language = useLanguage()
  const [store, setStore] = createStore({ minimized: false })
  let root: HTMLDivElement | undefined

  onMount(() => {
    if (!matchMedia("(pointer: coarse)").matches)
      root?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true })
  })

  const disabled = () => props.dock.busy() || props.dock.offline()

  return (
    <div
      ref={(el) => (root = el)}
      data-component="session-elicitation-dock"
      data-variant="windows"
      data-minimized={store.minimized || undefined}
    >
      <DockPrompt
        kind="question"
        collapsed={store.minimized}
        onKeyDown={props.keys}
        header={
          <>
            <div data-slot="question-header-top">
              <div data-slot="question-header-title">
                <Icon name="lock" size="normal" />
                <span>{language.t("session.secret.title")}</span>
              </div>
              <IconButton
                icon={<Icon name="chevron-down" size="normal" />}
                variant="ghost"
                size="normal"
                style={{ transform: store.minimized ? "rotate(180deg)" : undefined }}
                aria-expanded={!store.minimized}
                aria-label={language.t(store.minimized ? "session.question.restore" : "session.question.minimize")}
                onClick={() => setStore("minimized", (value) => !value)}
              />
            </div>
            <Show when={store.minimized && props.dock.fields()[0]}>
              {(field) => (
                <div data-slot="question-collapsed-title" onClick={() => setStore("minimized", false)}>
                  {field().title ?? field().key}
                </div>
              )}
            </Show>
          </>
        }
        footer={
          <Show when={!store.minimized}>
            <Button variant="ghost" size="normal" disabled={disabled()} onClick={props.dock.dismiss}>
              {language.t("provider.connect.form.skip")}
            </Button>
            <div data-slot="question-footer-actions">
              <Button
                data-slot="windows-question-advance"
                variant="contrast"
                size="normal"
                disabled={disabled() || props.incomplete()}
                onClick={props.send}
              >
                {language.t("ui.common.submit")}
              </Button>
            </div>
          </Show>
        }
      >
        <Show when={!store.minimized}>
          <div data-slot="windows-question-content" data-scrollable>
            <For each={props.dock.fields()}>
              {(field, index) => (
                <Show
                  when={field.type === "string" && field}
                  fallback={
                    <>
                      <Show when={index() === 0}>
                        <div data-slot="elicitation-privacy">{props.message}</div>
                      </Show>
                      <Control field={field} dock={props.dock} />
                    </>
                  }
                >
                  {(text) => (
                    <>
                      <div data-slot="elicitation-field-head">
                        <div data-slot="question-text">
                          <bdi>{text().title ?? text().key}</bdi>
                        </div>
                        <Show when={text().description || index() === 0}>
                          <div data-slot="elicitation-notes">
                            <Show when={text().description}>
                              {(description) => (
                                <div data-slot="elicitation-description">
                                  <LinkedText text={description()} />
                                </div>
                              )}
                            </Show>
                            <Show when={index() === 0}>
                              <div data-slot="elicitation-privacy">{props.message}</div>
                            </Show>
                          </div>
                        </Show>
                      </div>
                      <div data-slot="windows-question-custom-row">
                        <Icon name="edit" size="normal" />
                        <SecretInput field={text()} dock={props.dock} slot="windows-question-custom" />
                      </div>
                    </>
                  )}
                </Show>
              )}
            </For>
          </div>
        </Show>
      </DockPrompt>
    </div>
  )
}

// The composer layout: the question card's first line and dismiss, then a field's answer in the input bar. With more
// than one field, the answers sit in the card and the bar keeps only its two buttons.
function SecretComposer(props: SecretProps) {
  const language = useLanguage()
  let root: HTMLDivElement | undefined

  onMount(() => {
    if (!matchMedia("(pointer: coarse)").matches)
      root?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true })
  })

  const inline = createMemo(() => {
    const fields = props.dock.fields()
    const [only] = fields

    return fields.length === 1 && only?.type === "string" ? only : undefined
  })

  const disabled = () => props.dock.busy() || props.dock.offline()

  return (
    <div ref={(el) => (root = el)} data-component="session-elicitation-dock" data-composer>
      <DockPrompt
        kind="question"
        onKeyDown={props.keys}
        header={
          <>
            <div data-slot="question-header-top">
              <div data-slot="question-header-actions">
                <Tooltip placement="top" value={language.t("ui.common.dismiss")}>
                  <IconButton
                    icon={<Icon name="close" size="normal" />}
                    variant="ghost"
                    size="large"
                    disabled={props.dock.busy()}
                    onClick={props.dock.dismiss}
                    aria-label={language.t("ui.common.dismiss")}
                    aria-keyshortcuts="Escape"
                  />
                </Tooltip>
              </div>
            </div>
            <div data-slot="question-details">
              <div data-slot="question-text">
                <bdi>{inline()?.title ?? inline()?.key ?? language.t("session.secret.title")}</bdi>
              </div>
              <div data-slot="elicitation-notes">
                <Show when={inline()?.description}>
                  {(description) => (
                    <div data-slot="elicitation-description">
                      <LinkedText text={description()} />
                    </div>
                  )}
                </Show>
                <div data-slot="elicitation-privacy">{props.message}</div>
              </div>
            </div>
          </>
        }
        footer={
          <>
            <div data-slot="question-footer-start">
              <Button
                data-slot="question-ignore"
                variant="ghost"
                size="normal"
                disabled={props.dock.busy()}
                onClick={props.dock.dismiss}
              >
                {language.t("session.question.ignore")}
              </Button>
            </div>
            <Show when={inline()}>
              {(field) => <SecretInput field={field()} dock={props.dock} slot="question-custom-input" />}
            </Show>
            <div data-slot="question-footer-actions">
              <Button
                data-slot="question-advance"
                variant="submit"
                size="normal"
                disabled={disabled() || props.incomplete()}
                onClick={props.send}
              >
                {language.t("ui.promptInput.send")}
              </Button>
            </div>
          </>
        }
      >
        <Show when={!inline()}>
          <div data-slot="elicitation-fields">
            <For each={props.dock.fields()}>
              {(field) => (
                <div data-slot="elicitation-field">
                  <Show when={field.type === "string" && field} fallback={<Control field={field} dock={props.dock} />}>
                    {(text) => (
                      <>
                        <span data-slot="elicitation-title">{text().title ?? text().key}</span>
                        <SecretInput field={text()} dock={props.dock} slot="question-custom-input" />
                      </>
                    )}
                  </Show>
                </div>
              )}
            </For>
          </div>
        </Show>
      </DockPrompt>
    </div>
  )
}

function SecretInput(props: { field: FormStringField; dock: Dock; slot: string }) {
  const language = useLanguage()

  return (
    <input
      type={inputType(props.field.format)}
      data-slot={props.slot}
      autocomplete={props.field.format === "secret" ? "new-password" : undefined}
      value={props.dock.draft().text[props.field.key] ?? ""}
      placeholder={props.field.placeholder ?? language.t("session.secret.placeholder")}
      disabled={props.dock.busy()}
      aria-label={props.field.title ?? props.field.key}
      onInput={(event) => props.dock.setText(props.field.key, event.currentTarget.value)}
    />
  )
}

function Control(props: { field: Field; dock: Dock }) {
  const language = useLanguage()
  const platform = usePlatform()

  return (
    <Branch>
      <Match when={props.field.type === "boolean" && props.field}>
        {(field) => (
          <>
            <Label field={field()} />
            <Switch
              hideLabel
              checked={props.dock.draft().flag[field().key] === true}
              onChange={(checked) => props.dock.setFlag(field().key, checked)}
              disabled={props.dock.busy()}
            >
              {field().title ?? field().key}
            </Switch>
          </>
        )}
      </Match>
      <Match when={(props.field.type === "number" || props.field.type === "integer") && props.field}>
        {(field) => (
          <>
            <Label field={field()} />
            <TextInput
              type="number"
              numeric
              step={field().type === "integer" ? 1 : "any"}
              value={props.dock.draft().number[field().key] ?? ""}
              disabled={props.dock.busy()}
              aria-label={field().title ?? field().key}
              onInput={(event) => props.dock.setNumber(field().key, event.currentTarget.value)}
            />
          </>
        )}
      </Match>
      <Match when={props.field.type === "string" && props.field.options?.length ? props.field : undefined}>
        {(select) => (
          <>
            <Label field={select()} />
            <Select
              aria-label={select().title ?? select().key}
              options={select().options ?? []}
              current={select().options?.find((option) => option.value === props.dock.draft().text[select().key])}
              value={(option) => option.value}
              label={(option) => option.label}
              onSelect={(option) => props.dock.setText(select().key, option?.value ?? "")}
              placeholder={language.t("session.elicitation.selectPlaceholder")}
              disabled={props.dock.busy()}
            />
          </>
        )}
      </Match>
      <Match when={props.field.type === "string" && props.field}>
        {(text) => (
          <>
            <Label field={text()} />
            <TextInput
              type={inputType(text().format)}
              autocomplete={text().format === "secret" ? "new-password" : undefined}
              value={props.dock.draft().text[text().key] ?? ""}
              placeholder={text().placeholder}
              disabled={props.dock.busy()}
              aria-label={text().title ?? text().key}
              onInput={(event) => props.dock.setText(text().key, event.currentTarget.value)}
            />
          </>
        )}
      </Match>
      <Match when={props.field.type === "multiselect" && props.field}>
        {(multi) => (
          <>
            <Label field={multi()} />
            <For each={multi().options}>
              {(option) => (
                <Checkbox
                  checked={(props.dock.draft().list[multi().key] ?? []).includes(option.value)}
                  disabled={props.dock.busy()}
                  onChange={(checked) => props.dock.toggle(multi().key, option.value, checked)}
                >
                  {option.label}
                </Checkbox>
              )}
            </For>
          </>
        )}
      </Match>
      <Match when={props.field.type === "external" && props.field}>
        {(external) => (
          <>
            <Label field={external()} />
            <div data-slot="elicitation-external">
              <span data-slot="elicitation-url">{external().url}</span>
              <Button
                variant="neutral"
                size="small"
                disabled={props.dock.busy()}
                onClick={() => platform.openExternal(external().url)}
              >
                {language.t("common.open")}
              </Button>
            </div>
          </>
        )}
      </Match>
    </Branch>
  )
}

function Label(props: { field: Field }) {
  return (
    <Show when={props.field.title || props.field.description}>
      <div data-slot="elicitation-label">
        <Show when={props.field.title}>
          <span data-slot="elicitation-title">{props.field.title}</span>
        </Show>
        <Show when={props.field.description}>
          {(description) => (
            <span data-slot="elicitation-description">
              <LinkedText text={description()} />
            </span>
          )}
        </Show>
      </div>
    </Show>
  )
}

function inputType(format: FormStringField["format"]) {
  return format ? inputTypes[format] : "text"
}
