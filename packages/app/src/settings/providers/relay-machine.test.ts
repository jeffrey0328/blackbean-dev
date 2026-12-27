import { expect, test } from "bun:test"
import { transition, view, type State } from "./relay-machine"

const server = { id: "first", name: "Office", host: "office", proxyPort: 8080 }

const data = { servers: [server], bindings: [] }

const edit = transition({ type: "ready", content: { data } }, { type: "edit", server })

test("editing a verified server invalidates the probe and a late response cannot verify the new port", () => {
  const attempt = Symbol()
  const request = { action: "verify" as const, relay: view(edit).relay }
  const pending = transition(edit, { type: "start", request, attempt })
  const verified = transition(pending, { type: "done", attempt, data })
  expect(view(verified).verified).toBe(true)
  const changed = transition(verified, { type: "change", field: "proxyPort", value: "9000" })
  expect(view(changed).verified).toBe(false)
  expect(transition(changed, { type: "start", request: { action: "save" }, attempt: Symbol() })).toBe(changed)
  const retry = transition(changed, { type: "start", request: { action: "verify", relay: view(changed).relay }, attempt: Symbol() })
  expect(transition(retry, { type: "done", attempt, data })).toBe(retry)
  const disposed = transition(retry, { type: "dispose" })
  expect(transition(disposed, { type: "done", attempt, data })).toBe(disposed)
})

test("an unsuccessful switch keeps the original provider binding visible", () => {
  const binding = { providerID: "example", enabled: true, serverID: server.id }
  const state: State = { type: "ready", content: { data: { ...data, bindings: [binding] } } }
  const attempt = Symbol()
  const pending = transition(state, { type: "start", request: { action: "bind", binding: { ...binding, serverID: "other" } }, attempt })
  const failed = transition(pending, { type: "failed", attempt })
  expect(view(failed).busy).toBe(false)
  expect(view(failed).error).toBe("bind")
  expect(view(failed).data?.bindings).toEqual([binding])
})
