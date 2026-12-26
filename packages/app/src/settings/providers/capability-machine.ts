import { confirmID, notifyID, type ExtensionSettings } from "./extension-catalog"

type Change = { enabled: boolean } | { url: string }

type Editor = { settings: ExtensionSettings; draft?: string; issued: number }

type State =
  | (Editor & { status: "idle" })
  | (Editor & { status: "saving"; id: string; change: Change })
  | (Editor & { status: "failed"; id: string; reason: "invalid" | "request" | "timeout" })
  | { status: "disposed" }

export type CapabilityEvent =
  | { type: "synced"; settings: ExtensionSettings }
  | { type: "edited"; url: string }
  | { type: "toggle"; id: string; enabled: boolean }
  | { type: "save" }
  | { type: "saved" | "failed" | "timeout"; attempt: number }
  | { type: "disposed" }

type Effect = { type: "write"; attempt: number; id: string; change: Change } | { type: "refresh" }

type Transition = { state: State; effect?: Effect }

export function createCapabilityState(settings: ExtensionSettings): State {
  return { status: "idle", issued: 0, settings }
}

export function transitionCapability(state: State, event: CapabilityEvent): Transition {
  if (state.status === "disposed") return { state }

  if (event.type === "disposed") return { state: { status: "disposed" } }

  if (event.type === "synced") return { state: { ...state, settings: event.settings } }

  const editor = { settings: state.settings, draft: state.draft, issued: state.issued }

  if (state.status === "saving") {
    if (!("attempt" in event) || event.attempt !== state.issued) return { state }
    const id = state.id

    if (event.type !== "saved")
      return {
        state: { ...editor, status: "failed", id, reason: event.type === "timeout" ? "timeout" : "request" },
        effect: { type: "refresh" },
      }

    return {
      state: {
        ...editor,
        status: "idle",
        draft: "url" in state.change ? undefined : state.draft,
        settings: { ...state.settings, [id]: { ...state.settings[id], ...state.change } },
      },
      effect: { type: "refresh" },
    }
  }

  if (event.type === "edited") return { state: { ...editor, status: "idle", draft: event.url } }

  if (event.type !== "toggle" && event.type !== "save") return { state }

  const id = event.type === "toggle" ? event.id : notifyID
  const change: Change = event.type === "toggle" ? { enabled: event.enabled } : { url: state.draft?.trim() ?? "" }

  if ("url" in change && change.url && (!/^https?:\/\//i.test(change.url) || !URL.canParse(change.url)))
    return { state: { ...editor, status: "failed", id, reason: "invalid" } }
  const attempt = state.issued + 1

  return {
    state: { ...editor, status: "saving", issued: attempt, id, change },
    effect: { type: "write", id, attempt, change },
  }
}

export function capabilityView(state: State) {
  const settings: ExtensionSettings = state.status === "disposed" ? {} : state.settings
  const saved = settings[notifyID]?.url ?? ""
  const url = state.status === "disposed" ? "" : (state.draft ?? saved)

  return {
    settings,
    url,
    busy: state.status === "saving" || state.status === "disposed",
    unchanged: url.trim() === saved,
    saving: state.status === "saving" ? state.id : undefined,
    savingUrl: state.status === "saving" && "url" in state.change,
    error: (id: string) => (state.status === "failed" && state.id === id ? state.reason : undefined),
    enabled: (id: string) => settings[id]?.enabled ?? (id !== confirmID && id !== notifyID),
  }
}
