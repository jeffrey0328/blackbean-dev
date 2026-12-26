import { describe, expect, test } from "bun:test"
import { capabilityView, createCapabilityState, transitionCapability } from "./capability-machine"
import { confirmID, notifyID } from "./extension-catalog"

describe("extension changes", () => {
  test("a notification URL and the switch are independent writes, even across a config refresh", () => {
    const initial = createCapabilityState({})
    expect(capabilityView(initial).enabled(confirmID)).toBe(false)
    expect(capabilityView(initial).enabled(notifyID)).toBe(false)
    const edited = transitionCapability(initial, { type: "edited", url: " https://hooks.example/one " })
    const saving = transitionCapability(edited.state, { type: "save" })
    expect(saving.effect).toEqual({
      type: "write",
      id: notifyID,
      attempt: 1,
      change: { url: "https://hooks.example/one" },
    })
    const toggle = { type: "toggle", id: notifyID, enabled: true } as const
    expect(transitionCapability(saving.state, toggle).state).toBe(saving.state)
    const synced = transitionCapability(saving.state, { type: "synced", settings: { other: { enabled: false } } })
    const saved = transitionCapability(synced.state, { type: "saved", attempt: 1 })
    expect(saved.effect).toEqual({ type: "refresh" })
    expect(capabilityView(saved.state).enabled(notifyID)).toBe(false)
    const enabling = transitionCapability(saved.state, toggle)
    expect(enabling.effect).toEqual({ type: "write", id: notifyID, attempt: 2, change: { enabled: true } })
    const enabled = transitionCapability(enabling.state, { type: "saved", attempt: 2 })
    expect(capabilityView(enabled.state).settings).toEqual({
      other: { enabled: false },
      [notifyID]: { enabled: true, url: "https://hooks.example/one" },
    })
  })

  test.each(["file:///tmp/hook", "https://", "not a URL"])("rejects %s before saving", (url) => {
    const edited = transitionCapability(createCapabilityState({}), { type: "edited", url })
    const result = transitionCapability(edited.state, { type: "save" })
    expect(result.effect).toBeUndefined()
    expect(capabilityView(result.state).error(notifyID)).toBe("invalid")
  })

  test("clearing a saved destination removes it without changing the switch", () => {
    const initial = createCapabilityState({ [notifyID]: { enabled: true, url: "https://hooks.example/one" } })
    const edited = transitionCapability(initial, { type: "edited", url: " " })
    const saving = transitionCapability(edited.state, { type: "save" })
    expect(saving.effect).toEqual({ type: "write", id: notifyID, attempt: 1, change: { url: "" } })
    const saved = transitionCapability(saving.state, { type: "saved", attempt: 1 })
    expect(capabilityView(saved.state).settings[notifyID]).toEqual({ enabled: true, url: "" })
  })

  test("failed or timed out writes retain the draft and late results cannot settle a retry or a disposed editor", () => {
    const url = "http://localhost:1234/hooks"
    const edited = transitionCapability(createCapabilityState({}), { type: "edited", url })
    const saving = transitionCapability(edited.state, { type: "save" })
    const timeout = transitionCapability(saving.state, { type: "timeout", attempt: 1 })
    expect(capabilityView(timeout.state).busy).toBe(false)
    expect(capabilityView(timeout.state).error(notifyID)).toBe("timeout")
    const retry = transitionCapability(timeout.state, { type: "save" })
    expect(transitionCapability(retry.state, { type: "saved", attempt: 1 }).state).toBe(retry.state)
    const failed = transitionCapability(retry.state, { type: "failed", attempt: 2 })
    expect(capabilityView(failed.state).error(notifyID)).toBe("request")
    expect(capabilityView(failed.state).url).toBe(url)
    const last = transitionCapability(failed.state, { type: "save" })
    const closed = transitionCapability(last.state, { type: "disposed" })
    expect(transitionCapability(closed.state, { type: "saved", attempt: 3 }).state).toBe(closed.state)
  })
})
