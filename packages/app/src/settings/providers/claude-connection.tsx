import { Loader } from "@opencode/ui/loader"
import { createSignal, For, onCleanup, Show, untrack, type JSX } from "solid-js"
import { claudeDefaultNames, claudeServer, replaceClaudeConnection } from "@/providers/connect/claude-switch"
import { claudeAgentMethodCopy } from "@/providers/connect/dialog-machine"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { formatServerError } from "@/runtime/server/errors"
import type { ProviderAccount } from "./accounts"
import {
  transitionClaudeConnection,
  type ClaudeConnectionEvent,
  type ClaudeConnectionState,
} from "./claude-connection-machine"

/** The two ways Claude Agent can connect, as one choice. Picking the other one replaces the connection. */
export function ClaudeConnectionChoice(props: {
  directory?: string
  name: string
  /** The connection in use. Neither method is checked for one saved before there were two. */
  connection: ProviderAccount | undefined
  /** The buttons for that connection, shown on the row of its method. */
  actions: (connection: () => ProviderAccount, busy: () => boolean) => JSX.Element
  methods: readonly string[]
  disabled: boolean
  onSwitched: () => void
}) {
  const language = useLanguage()
  const sdk = useServerSDK()
  const [state, setState] = createSignal<ClaudeConnectionState>({ status: "idle", attempt: 0 })

  const dispatch = (event: ClaudeConnectionEvent) => {
    const current = untrack(state)
    const next = transitionClaudeConnection(current, event)

    if (next === current) return
    setState(next)

    if (next.status !== "switching") return

    void replaceClaudeConnection(claudeServer(sdk.api, props.directory ? { directory: props.directory } : undefined), {
      methodID: next.methodID,
      label: claudeAgentMethodLabel(next.methodID),
      defaultNames: claudeDefaultNames(language),
    })
      .then(
        () => dispatch({ type: "switch.succeeded", attempt: next.attempt }),
        (error) => dispatch({ type: "switch.failed", attempt: next.attempt, error }),
      )
      // The connections changed on the server even when the page was left or the switch failed.
      .finally(props.onSwitched)
  }

  const claudeAgentMethodLabel = (methodID: string) => {
    const copy = claudeAgentMethodCopy(methodID)

    return copy && language.t(copy.label)
  }

  const switching = () => {
    const current = state()

    return current.status === "switching" ? current.methodID : undefined
  }

  const error = () => {
    const current = state()

    return current.status === "idle" ? current.error : undefined
  }

  const busy = () => props.disabled || !!switching()

  // A connection neither method made still needs its buttons, so it gets a row of its own.
  const unlisted = () => {
    const connection = props.connection

    return connection && !props.methods.includes(connection.methodID ?? "") ? connection : undefined
  }

  onCleanup(() => dispatch({ type: "disposed" }))

  return (
    <>
      <Show when={unlisted()}>
        {(connection) => (
          <div class="settings-provider-account-row">
            <span class="min-w-0 flex-1 truncate">
              <bdi dir="auto">{connection().label}</bdi>
            </span>
            {props.actions(connection, busy)}
          </div>
        )}
      </Show>
      <div role="radiogroup" aria-label={props.name} data-component="claude-agent-connection" data-focus-scope>
        <For each={props.methods}>
          {(methodID) => {
            const connected = () => (props.connection?.methodID === methodID ? props.connection : undefined)

            return (
              <div class="settings-provider-account-row">
                <label class="settings-provider-account-choice">
                  <input
                    type="radio"
                    name="claude-agent-method"
                    value={methodID}
                    checked={(switching() ?? props.connection?.methodID) === methodID}
                    disabled={busy()}
                    onChange={() => dispatch({ type: "method.selected", methodID })}
                  />
                  <bdi dir="auto">{claudeAgentMethodLabel(methodID)}</bdi>
                </label>
                <Show when={connected()}>
                  {(connection) => (
                    <>
                      <Show when={connection().label !== claudeAgentMethodLabel(methodID)}>
                        <bdi dir="auto" class="min-w-0 truncate text-13-regular text-v2-text-text-muted">
                          {connection().label}
                        </bdi>
                      </Show>
                      {props.actions(connection, busy)}
                    </>
                  )}
                </Show>
              </div>
            )
          }}
        </For>
      </div>
      <Show when={switching()}>
        <div role="status" class="flex items-center gap-2 py-2 text-13-regular text-v2-text-text-muted">
          <Loader class="size-4 shrink-0" />
          {language.t("provider.connect.claudeAgent.checking")}
        </div>
      </Show>
      <Show when={error()}>
        {(cause) => (
          <div role="alert" class="settings-custom-provider-error py-2">
            {formatServerError(cause(), language.t)}
          </div>
        )}
      </Show>
    </>
  )
}
