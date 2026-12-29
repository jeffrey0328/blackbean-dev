import { Button } from "@opencode/ui/button"
import { Field } from "@opencode/ui/field"
import { Loader } from "@opencode/ui/loader"
import { TextInput } from "@opencode/ui/text-input"
import { Predicate } from "effect"
import { createSignal, For, Index, onCleanup, onMount, Show, untrack } from "solid-js"
import {
  CLAUDE_SWITCH_CHECK_TIMEOUT_MS,
  claudeDefaultNames,
  claudeServer,
  replaceClaudeConnection,
} from "@/providers/connect/claude-switch"
import { CLAUDE_AGENT_INTEGRATION, claudeAgentMethodCopy } from "@/providers/connect/dialog-machine"
import type { useModels } from "@/providers/models/models"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { formatServerError } from "@/runtime/server/errors"
import { useProviderAccountActions } from "./account-actions"
import type { ProviderAccount } from "./accounts"
import { transitionClaudeEdit, type ClaudeEditEvent, type ClaudeEditState } from "./claude-edit-machine"
import { ModelCard } from "./model-card"

/**
 * Claude Agent's models come from Claude Code, so its connection takes a name and a method, and its models are only
 * shown, with a new fetch of them.
 */
export function ClaudeEditForm(props: {
  directory?: string
  account: ProviderAccount
  name: string
  methods: readonly string[]
  models: ReturnType<ReturnType<typeof useModels>["listed"]>
  /**
   * Checks Claude Code when the page opens. The model picker's location may not have Claude Code's models yet, so the
   * page checks its own connection first, and the cards fill without a press on 获取模型.
   */
  loadOnOpen?: boolean
  onCancel: () => void
  onSaved: () => void
}) {
  const language = useLanguage()
  const sdk = useServerSDK()
  const accountActions = useProviderAccountActions(() => props.directory)
  const [label, setLabel] = createSignal(untrack(() => props.account.label))
  const [methodID, setMethodID] = createSignal(untrack(() => props.account.methodID))
  const [state, setState] = createSignal<ClaudeEditState>({ status: "idle", attempt: 0 })
  const abort = new AbortController()
  let submit: HTMLButtonElement | undefined

  const methodName = (id: string) => {
    const copy = claudeAgentMethodCopy(id)

    return copy && language.t(copy.label)
  }

  const dispatch = (event: ClaudeEditEvent) => {
    const current = untrack(state)
    const next = transitionClaudeEdit(current, event)

    if (next === current) return
    setState(next)

    if (next.status === "saved") return props.onSaved()

    if (next.status !== "fetching" && next.status !== "saving" && next.status !== "switching") return

    void request(next).then(
      () => dispatch({ type: "succeeded", attempt: next.attempt }),
      (error) => {
        dispatch({ type: "failed", attempt: next.attempt, error })

        // Disabling the button moved focus away; it returns beside the reason.
        if (next.status !== "fetching" && !abort.signal.aborted) submit?.focus()
      },
    )
  }

  const request = (next: Extract<ClaudeEditState, { status: "fetching" | "saving" | "switching" }>): Promise<void> => {
    const location = props.directory ? { directory: props.directory } : undefined
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(CLAUDE_SWITCH_CHECK_TIMEOUT_MS)])
    // The server's state also changes when a check fails or the page is left, so it is read again either way.
    const refresh = () => accountActions.refresh().catch(() => undefined)

    if (next.status === "saving")
      return sdk.api.credential.update({ credentialID: props.account.id, label: next.label }, { signal })

    // Leaving the page does not stop a switch: its server calls run to the end, so a refused one is always undone.
    if (next.status === "switching")
      return replaceClaudeConnection(claudeServer(sdk.api, location), {
        methodID: next.methodID,
        label: methodName(next.methodID),
        defaultNames: claudeDefaultNames(language),
        name: next.name,
      }).finally(refresh)

    return sdk.api.experimental.model
      .discover({ providerID: CLAUDE_AGENT_INTEGRATION, location }, { signal })
      .then(() => undefined)
      .finally(refresh)
  }

  const saving = () => state().status === "saving" || state().status === "switching"

  const busy = () => state().status === "fetching" || saving()

  const failure = (action: "fetch" | "save") => {
    const current = state()

    return current.status === "idle" && current.failure?.action === action ? current.failure : undefined
  }

  // Empty reads as the default: Claude Code reported no window for this model.
  const reportedContext = (model: (typeof props.models)[number]) => {
    const value = model.options.reportedContextWindow

    return Predicate.isNumber(value) ? String(value) : ""
  }

  onMount(() => {
    if (props.loadOnOpen) dispatch({ type: "fetch.requested" })
  })

  onCleanup(() => {
    abort.abort()
    dispatch({ type: "disposed" })
  })

  return (
    <>
      <Button
        variant="ghost-muted"
        size="normal"
        icon="chevron-left"
        class="settings-provider-back"
        autofocus
        disabled={saving()}
        onClick={props.onCancel}
      >
        {props.name}
      </Button>
      <div class="settings-section">
        <h3 class="settings-tab-title">{language.t("common.edit")}</h3>
        <form
          class="settings-custom-provider-form gap-4"
          data-component="claude-agent-edit"
          onSubmit={(event) => {
            event.preventDefault()
            dispatch({
              type: "save.requested",
              label: label(),
              current: props.account.label,
              methodID: methodID(),
              currentMethodID: props.account.methodID,
            })
          }}
        >
          <Field>
            <Field.Label>{language.t("settings.providers.account.name")}</Field.Label>
            <TextInput
              class="!w-full"
              appearance="large"
              autocomplete="off"
              dir="auto"
              maxLength={64}
              value={label()}
              disabled={saving()}
              onInput={(event) => setLabel(event.currentTarget.value)}
            />
          </Field>
          <div class="settings-custom-provider-field">
            <span class="settings-custom-provider-label">
              {language.t("provider.connect.claudeAgent.method.label")}
            </span>
            <div
              role="radiogroup"
              aria-label={language.t("provider.connect.claudeAgent.method.label")}
              class="flex flex-wrap gap-x-6"
              data-focus-scope
            >
              <For each={props.methods}>
                {(id) => (
                  <label class="settings-provider-account-choice flex !flex-none min-h-8 cursor-pointer items-center gap-3">
                    <input
                      type="radio"
                      name="claude-agent-method"
                      value={id}
                      checked={methodID() === id}
                      disabled={saving()}
                      onChange={() => setMethodID(id)}
                    />
                    <span>{methodName(id)}</span>
                  </label>
                )}
              </For>
            </div>
          </div>
          <div class="settings-custom-provider-field">
            <div class="flex w-full items-center justify-between gap-2">
              <span class="settings-custom-provider-label">{language.t("settings.providers.custom.models.label")}</span>
              <Button
                type="button"
                variant={state().status === "fetching" ? "loading" : "neutral"}
                size="small"
                icon={state().status === "fetching" ? undefined : "refresh"}
                class="settings-provider-fetch"
                disabled={busy()}
                onClick={() => dispatch({ type: "fetch.requested" })}
              >
                <Show when={state().status === "fetching"}>
                  <Loader class="size-4 shrink-0" />
                </Show>
                {language.t("settings.providers.custom.models.fetch")}
              </Button>
            </div>
            <Show when={failure("fetch")}>
              {(value) => (
                <div role="alert" class="settings-custom-provider-error">
                  {formatServerError(value().error, language.t)}
                </div>
              )}
            </Show>
            <Index each={props.models}>
              {(model) => (
                <ModelCard
                  readOnly
                  id={model().id}
                  name={model().name}
                  context={reportedContext(model())}
                  levels={Object.keys(model().variants ?? {})}
                  title={model().name}
                />
              )}
            </Index>
          </div>
          <Show when={state().status === "switching"}>
            <div role="status" class="flex items-center gap-2 text-13-regular text-v2-text-text-muted">
              <Loader class="size-4 shrink-0" />
              {language.t("provider.connect.claudeAgent.checking")}
            </div>
          </Show>
          <Show when={failure("save")}>
            {(value) => (
              <div role="alert" class="settings-custom-provider-error">
                {formatServerError(value().error, language.t)}
              </div>
            )}
          </Show>
          <div class="model-library-actions">
            <Button type="button" variant="neutral" disabled={saving()} onClick={props.onCancel}>
              {language.t("common.cancel")}
            </Button>
            <Button
              type="submit"
              variant="submit"
              ref={(element: HTMLButtonElement) => (submit = element)}
              disabled={busy() || !label().trim()}
            >
              {language.t("common.save")}
            </Button>
          </div>
        </form>
      </div>
    </>
  )
}
