/** The edit page of a Claude Agent connection: rename it, change how it connects, or fetch its models again. */
export type ClaudeEditState =
  | {
      readonly status: "idle"
      readonly attempt: number
      readonly failure?: { readonly action: "fetch" | "save"; readonly error: unknown }
    }
  | { readonly status: "fetching"; readonly attempt: number }
  | { readonly status: "saving"; readonly attempt: number; readonly label: string }
  /** The new method is checked before it replaces the connection. `name` is set only when the person changed it. */
  | {
      readonly status: "switching"
      readonly attempt: number
      readonly methodID: string
      readonly name: string | undefined
    }
  | { readonly status: "saved" }
  | { readonly status: "disposed" }

export type ClaudeEditEvent =
  | { readonly type: "fetch.requested" }
  | {
      readonly type: "save.requested"
      readonly label: string
      readonly current: string
      readonly methodID: string | undefined
      readonly currentMethodID: string | undefined
    }
  | { readonly type: "succeeded"; readonly attempt: number }
  | { readonly type: "failed"; readonly attempt: number; readonly error: unknown }
  | { readonly type: "disposed" }

export function transitionClaudeEdit(state: ClaudeEditState, event: ClaudeEditEvent): ClaudeEditState {
  if (event.type === "disposed") return { status: "disposed" }

  if (event.type === "fetch.requested")
    return state.status === "idle" ? { status: "fetching", attempt: state.attempt + 1 } : state

  if (event.type === "save.requested") {
    const label = event.label.trim()

    if (state.status !== "idle" || !label) return state
    const attempt = state.attempt + 1
    const renamed = label === event.current ? undefined : label

    if (event.methodID && event.methodID !== event.currentMethodID)
      return { status: "switching", attempt, methodID: event.methodID, name: renamed }

    return renamed ? { status: "saving", attempt, label: renamed } : { status: "saved" }
  }

  if (state.status === "idle" || state.status === "saved" || state.status === "disposed") return state

  if (event.attempt !== state.attempt) return state

  if (event.type === "failed")
    return {
      status: "idle",
      attempt: state.attempt,
      failure: { action: state.status === "fetching" ? "fetch" : "save", error: event.error },
    }

  return state.status === "fetching" ? { status: "idle", attempt: state.attempt } : { status: "saved" }
}
