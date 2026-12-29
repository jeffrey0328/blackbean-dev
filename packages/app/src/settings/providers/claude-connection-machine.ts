/** Choosing how Claude Agent connects, on its settings page. */
export type ClaudeConnectionState =
  | {
      readonly status: "idle"
      readonly attempt: number
      readonly error?: unknown
    }
  | {
      readonly status: "switching"
      readonly attempt: number
      readonly methodID: string
    }
  | { readonly status: "disposed" }

export type ClaudeConnectionEvent =
  | { readonly type: "method.selected"; readonly methodID: string }
  | { readonly type: "switch.succeeded"; readonly attempt: number }
  | {
      readonly type: "switch.failed"
      readonly attempt: number
      readonly error: unknown
    }
  | { readonly type: "disposed" }

export function transitionClaudeConnection(
  state: ClaudeConnectionState,
  event: ClaudeConnectionEvent,
): ClaudeConnectionState {
  if (event.type === "disposed") return { status: "disposed" }

  if (event.type === "method.selected")
    return state.status === "idle"
      ? {
          status: "switching",
          attempt: state.attempt + 1,
          methodID: event.methodID,
        }
      : state

  if (state.status !== "switching" || event.attempt !== state.attempt) return state

  if (event.type === "switch.failed") return { status: "idle", attempt: state.attempt, error: event.error }

  return { status: "idle", attempt: state.attempt }
}
