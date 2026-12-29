/** The edit page of a Claude Agent connection: rename it, or fetch its models again. */
export type ClaudeEditState =
  | {
      readonly status: "idle"
      readonly attempt: number
      readonly failure?: {
        readonly action: "fetch" | "save"
        readonly error: unknown
      }
    }
  | { readonly status: "fetching"; readonly attempt: number }
  | {
      readonly status: "saving"
      readonly attempt: number
      readonly label: string
    }
  | { readonly status: "saved" }
  | { readonly status: "disposed" }

export type ClaudeEditEvent =
  | { readonly type: "fetch.requested" }
  | {
      readonly type: "save.requested"
      readonly label: string
      readonly current: string
    }
  | { readonly type: "succeeded"; readonly attempt: number }
  | {
      readonly type: "failed"
      readonly attempt: number
      readonly error: unknown
    }
  | { readonly type: "disposed" }

export function transitionClaudeEdit(state: ClaudeEditState, event: ClaudeEditEvent): ClaudeEditState {
  if (event.type === "disposed") return { status: "disposed" }

  if (event.type === "fetch.requested")
    return state.status === "idle" ? { status: "fetching", attempt: state.attempt + 1 } : state

  if (event.type === "save.requested") {
    const label = event.label.trim()

    if (state.status !== "idle" || !label) return state

    return label === event.current ? { status: "saved" } : { status: "saving", attempt: state.attempt + 1, label }
  }

  if ((state.status !== "fetching" && state.status !== "saving") || event.attempt !== state.attempt) return state

  if (event.type === "failed")
    return {
      status: "idle",
      attempt: state.attempt,
      failure: {
        action: state.status === "fetching" ? "fetch" : "save",
        error: event.error,
      },
    }

  return state.status === "saving" ? { status: "saved" } : { status: "idle", attempt: state.attempt }
}
