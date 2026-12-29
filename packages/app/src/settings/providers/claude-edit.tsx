import { Button } from "@opencode/ui/button"
import { Field } from "@opencode/ui/field"
import { Loader } from "@opencode/ui/loader"
import { TextInput } from "@opencode/ui/text-input"
import { createSignal, For, onCleanup, Show, untrack } from "solid-js"
import { CLAUDE_SWITCH_CHECK_TIMEOUT_MS } from "@/providers/connect/claude-switch"
import { CLAUDE_AGENT_INTEGRATION } from "@/providers/connect/dialog-machine"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { formatServerError } from "@/runtime/server/errors"
import { useProviderAccountActions } from "./account-actions"
import type { ProviderAccount } from "./accounts"
import { transitionClaudeEdit, type ClaudeEditEvent, type ClaudeEditState } from "./claude-edit-machine"

/** Claude Agent's models come from Claude Code, so its connection only takes a name and a new fetch of that list. */
export function ClaudeEditForm(props: {
  directory?: string
  account: ProviderAccount
  name: string
  models: readonly { id: string; name: string }[]
  onCancel: () => void
  onSaved: () => void
}) {
  const language = useLanguage()
  const sdk = useServerSDK()
  const accountActions = useProviderAccountActions(() => props.directory)
  const [label, setLabel] = createSignal(untrack(() => props.account.label))
  const [state, setState] = createSignal<ClaudeEditState>({ status: "idle", attempt: 0 })
  const abort = new AbortController()

  const dispatch = (event: ClaudeEditEvent) => {
    const current = untrack(state)
    const next = transitionClaudeEdit(current, event)

    if (next === current) return
    setState(next)

    if (next.status === "saved") return props.onSaved()

    if (next.status !== "fetching" && next.status !== "saving") return

    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(CLAUDE_SWITCH_CHECK_TIMEOUT_MS)])

    const request: Promise<unknown> =
      next.status === "saving"
        ? sdk.api.credential.update({ credentialID: props.account.id, label: next.label }, { signal })
        : sdk.api.experimental.model
            .discover(
              {
                providerID: CLAUDE_AGENT_INTEGRATION,
                location: props.directory ? { directory: props.directory } : undefined,
              },
              { signal },
            )
            // A failed check also changes what the server reports, so the page reads it again either way.
            .finally(() => accountActions.refresh().catch(() => undefined))

    void request.then(
      () => dispatch({ type: "succeeded", attempt: next.attempt }),
      (error) => dispatch({ type: "failed", attempt: next.attempt, error }),
    )
  }

  const busy = () => state().status === "fetching" || state().status === "saving"

  const failure = () => {
    const current = state()

    return current.status === "idle" ? current.failure : undefined
  }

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
        disabled={state().status === "saving"}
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
              disabled={state().status === "saving"}
              onInput={(event) => setLabel(event.currentTarget.value)}
            />
          </Field>
          <div class="flex items-center justify-between gap-2">
            <span class="settings-custom-provider-label">{language.t("settings.providers.custom.models.label")}</span>
            <Show
              when={state().status !== "fetching"}
              fallback={
                <div role="status" class="flex items-center gap-2 text-13-regular text-v2-text-text-muted">
                  <Loader class="size-4 shrink-0" />
                  {language.t("common.loading")}
                </div>
              }
            >
              <Button
                type="button"
                variant="outline"
                disabled={busy()}
                onClick={() => dispatch({ type: "fetch.requested" })}
              >
                {language.t("settings.providers.custom.models.fetch")}
              </Button>
            </Show>
          </div>
          <Show when={failure()}>
            {(value) => (
              <div role="alert" class="settings-custom-provider-error">
                {formatServerError(value().error, language.t)}
              </div>
            )}
          </Show>
          <ul aria-label={language.t("settings.providers.custom.models.label")} class="flex flex-col gap-1">
            <For each={props.models}>
              {(model) => (
                <li class="text-13-regular text-v2-text-text-base">
                  <bdi dir="auto">{model.name}</bdi>
                </li>
              )}
            </For>
          </ul>
          <div class="model-library-actions">
            <Button type="button" variant="neutral" disabled={state().status === "saving"} onClick={props.onCancel}>
              {language.t("common.cancel")}
            </Button>
            <Button type="submit" variant="submit" disabled={busy() || !label().trim()}>
              {language.t("common.save")}
            </Button>
          </div>
        </form>
      </div>
    </>
  )
}
