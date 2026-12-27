import type { ExperimentalModelRelayInput, ModelRelays, ModelRelayServer } from "@opencode/client/promise"

type Draft = { id?: string; name: string; host: string; port: string; user: string; proxyPort: string }

type Content = { data: ModelRelays; draft?: Draft }

export type State =
  | { type: "empty" | "disposed" }
  | { type: "pending"; attempt: symbol; request: ExperimentalModelRelayInput; content?: Content }
  | { type: "ready" | "verified"; content: Content }
  | { type: "error"; action: ExperimentalModelRelayInput["action"]; content?: Content }

type Event =
  | { type: "edit"; server?: ModelRelayServer }
  | { type: "cancel" | "dispose" }
  | { type: "change"; field: Exclude<keyof Draft, "id">; value: string }
  | { type: "start"; request: ExperimentalModelRelayInput; attempt: symbol }
  | { type: "done"; data: ModelRelays; attempt: symbol }
  | { type: "failed"; attempt: symbol }

export function transition(state: State, event: Event): State {
  if (state.type === "disposed") return state

  if (event.type === "dispose") return { type: "disposed" }

  if (state.type === "pending") {
    if (!("attempt" in event) || event.attempt !== state.attempt) return state

    if (event.type === "failed") return { type: "error", action: state.request.action, content: state.content }

    if (event.type !== "done") return state

    if (state.request.action === "verify")
      return { type: "verified", content: { data: event.data, draft: state.content?.draft } }

    return { type: "ready", content: { data: event.data } }
  }

  const content = "content" in state ? state.content : undefined

  if (event.type === "start") {
    if (event.request.action !== "read" && !content) return state

    if (event.request.action === "save" && state.type !== "verified") return state

    return { type: "pending", attempt: event.attempt, request: event.request, content }
  }

  if (!content) return state

  if (event.type === "cancel") return { type: "ready", content: { data: content.data } }

  if (event.type === "edit") {
    const server = event.server

    const draft = {
      id: server?.id,
      name: server?.name ?? "",
      host: server?.host ?? "",
      user: server?.user ?? "",
      port: String(server?.port ?? ""),
      proxyPort: String(server?.proxyPort ?? ""),
    }

    return { type: "ready", content: { ...content, draft } }
  }

  if (event.type === "change" && content.draft)
    return { type: "ready", content: { ...content, draft: { ...content.draft, [event.field]: event.value } } }

  return state
}

export function view(state: State) {
  const content = "content" in state ? state.content : undefined
  const draft = content?.draft
  const port = (text: string) => /^\d+$/.test(text) && Number(text) > 0 && Number(text) <= 65535

  const duplicate =
    draft && content.data.servers.some((server) => server.id !== draft.id && server.name === draft.name.trim())

  const relay =
    draft &&
    draft.name.trim() &&
    !duplicate &&
    draft.host.trim() &&
    port(draft.proxyPort) &&
    (!draft.port || port(draft.port))
      ? {
          name: draft.name.trim(),
          host: draft.host.trim(),
          user: draft.user.trim() || undefined,
          port: draft.port ? Number(draft.port) : undefined,
          proxyPort: Number(draft.proxyPort),
        }
      : undefined

  return {
    data: content?.data,
    busy: state.type === "pending",
    verified: state.type === "verified",
    error: state.type === "error" ? state.action : undefined,
    draft,
    duplicate,
    relay,
  }
}
