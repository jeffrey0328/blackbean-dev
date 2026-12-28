import type { SessionInfo } from "@opencode/client/promise"
import type { ServerConnection } from "@/runtime/server/registry"

/** The screen that asked to open a session: a result lands only while the user is still there. */
export type SessionNavigateOrigin = {
  readonly server: ServerConnection.Key
  readonly sessionID: string | undefined
}

/**
 * A subagent opens directly: the route owns loading and retrying it. A session ID in Markdown must first
 * be looked up on this server; leaving the screen or clicking another target cancels that lookup.
 */
export type SessionUINavigateState =
  | { readonly status: "idle"; readonly attempt: number }
  | {
      readonly status: "resolving"
      readonly attempt: number
      readonly origin: SessionNavigateOrigin
      readonly targetSessionID: string
    }
  | { readonly status: "disposed" }

export type SessionUINavigateEvent =
  | { readonly type: "child.requested"; readonly origin: SessionNavigateOrigin; readonly targetSessionID: string }
  | { readonly type: "referenced.requested"; readonly origin: SessionNavigateOrigin; readonly targetSessionID: string }
  | { readonly type: "referenced.resolved"; readonly attempt: number; readonly session: SessionInfo }
  | { readonly type: "referenced.missing"; readonly attempt: number }
  | { readonly type: "referenced.failed"; readonly attempt: number; readonly cause: unknown }
  | { readonly type: "origin.changed"; readonly origin: SessionNavigateOrigin }
  | { readonly type: "disposed" }

export type SessionUINavigateEffect =
  | { readonly type: "child.navigate"; readonly origin: SessionNavigateOrigin; readonly targetSessionID: string }
  | { readonly type: "referenced.lookup"; readonly attempt: number; readonly targetSessionID: string }
  | { readonly type: "referenced.abort"; readonly attempt: number }
  | { readonly type: "referenced.open"; readonly server: ServerConnection.Key; readonly session: SessionInfo }
  | { readonly type: "toast.not-found" }
  | { readonly type: "toast.request-failed"; readonly cause: unknown }

export type SessionUINavigateTransition = {
  readonly state: SessionUINavigateState
  readonly effects: readonly SessionUINavigateEffect[]
}

const NO_EFFECTS: readonly never[] = Object.freeze([])

export const INITIAL_SESSION_UI_NAVIGATE_STATE: SessionUINavigateState = Object.freeze({ status: "idle", attempt: 0 })

const DISPOSED: SessionUINavigateState = Object.freeze({ status: "disposed" })

export function transitionSessionUINavigate(
  state: SessionUINavigateState,
  event: SessionUINavigateEvent,
): SessionUINavigateTransition {
  if (state.status === "disposed") return { state, effects: NO_EFFECTS }

  if (event.type === "disposed") return { state: DISPOSED, effects: abort(state) }

  if (event.type === "origin.changed") {
    if (state.status === "idle" || sameOrigin(state.origin, event.origin)) return { state, effects: NO_EFFECTS }

    return { state: { status: "idle", attempt: state.attempt }, effects: abort(state) }
  }

  if (event.type === "child.requested") {
    if (event.origin.sessionID === event.targetSessionID) return { state, effects: NO_EFFECTS }

    return {
      state: { status: "idle", attempt: state.attempt },
      effects: [...abort(state), { type: "child.navigate", origin: event.origin, targetSessionID: event.targetSessionID }],
    }
  }

  if (event.type === "referenced.requested") {
    if (
      state.status === "resolving" &&
      state.targetSessionID === event.targetSessionID &&
      sameOrigin(state.origin, event.origin)
    )
      return { state, effects: NO_EFFECTS }
    const attempt = state.attempt + 1

    return {
      state: { status: "resolving", attempt, origin: event.origin, targetSessionID: event.targetSessionID },
      effects: [...abort(state), { type: "referenced.lookup", attempt, targetSessionID: event.targetSessionID }],
    }
  }

  if (state.status !== "resolving" || state.attempt !== event.attempt) return { state, effects: NO_EFFECTS }

  const idle: SessionUINavigateState = { status: "idle", attempt: state.attempt }

  if (event.type === "referenced.resolved")
    return { state: idle, effects: [{ type: "referenced.open", server: state.origin.server, session: event.session }] }

  if (event.type === "referenced.missing") return { state: idle, effects: [{ type: "toast.not-found" }] }

  return { state: idle, effects: [{ type: "toast.request-failed", cause: event.cause }] }
}

function sameOrigin(a: SessionNavigateOrigin, b: SessionNavigateOrigin) {
  return a.server === b.server && a.sessionID === b.sessionID
}

function abort(state: SessionUINavigateState): readonly SessionUINavigateEffect[] {
  return state.status === "resolving" ? [{ type: "referenced.abort", attempt: state.attempt }] : NO_EFFECTS
}
