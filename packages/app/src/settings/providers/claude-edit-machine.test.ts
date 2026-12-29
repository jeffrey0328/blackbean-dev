import { expect, test } from "bun:test"
import { transitionClaudeEdit, type ClaudeEditEvent, type ClaudeEditState } from "./claude-edit-machine"

const idle: ClaudeEditState = { status: "idle", attempt: 0 }

const save = (label: string, methodID = "claude-account", currentMethodID = "claude-account"): ClaudeEditEvent => ({
  type: "save.requested",
  label,
  current: "Home",
  methodID,
  currentMethodID,
})

test("fetching keeps the page open and shows why it failed", () => {
  const fetching = transitionClaudeEdit(idle, { type: "fetch.requested" })

  expect(transitionClaudeEdit(fetching, { type: "fetch.requested" })).toBe(fetching)
  expect(transitionClaudeEdit(fetching, save("Work"))).toBe(fetching)
  expect(transitionClaudeEdit(fetching, { type: "succeeded", attempt: 1 })).toEqual({ status: "idle", attempt: 1 })

  const failed = transitionClaudeEdit(fetching, { type: "failed", attempt: 1, error: "not logged in" })
  expect(failed).toEqual({ status: "idle", attempt: 1, failure: { action: "fetch", error: "not logged in" } })

  const again = transitionClaudeEdit(failed, { type: "fetch.requested" })
  expect(transitionClaudeEdit(again, { type: "succeeded", attempt: 1 })).toBe(again)
})

test("saving renames, leaves once the server has the name, and stays on a failure", () => {
  const saving = transitionClaudeEdit(idle, save(" Work "))

  expect(saving).toEqual({ status: "saving", attempt: 1, label: "Work" })
  expect(transitionClaudeEdit(saving, { type: "succeeded", attempt: 1 })).toEqual({ status: "saved" })
  expect(transitionClaudeEdit(saving, { type: "failed", attempt: 1, error: "offline" })).toEqual({
    status: "idle",
    attempt: 1,
    failure: { action: "save", error: "offline" },
  })

  const disposed = transitionClaudeEdit(saving, { type: "disposed" })
  expect(transitionClaudeEdit(disposed, { type: "succeeded", attempt: 1 })).toBe(disposed)
})

test("saving another method checks it first, takes no second submit, and stays with the reason when refused", () => {
  const switching = transitionClaudeEdit(idle, save("Home", "claude-settings"))

  expect(switching).toEqual({ status: "switching", attempt: 1, methodID: "claude-settings", name: undefined })
  expect(transitionClaudeEdit(switching, save("Home", "claude-settings"))).toBe(switching)
  expect(transitionClaudeEdit(switching, { type: "fetch.requested" })).toBe(switching)

  const refused = transitionClaudeEdit(switching, { type: "failed", attempt: 1, error: "no relay" })
  expect(refused).toEqual({ status: "idle", attempt: 1, failure: { action: "save", error: "no relay" } })

  const again = transitionClaudeEdit(refused, save("Work", "claude-settings"))
  expect(again).toEqual({ status: "switching", attempt: 2, methodID: "claude-settings", name: "Work" })
  expect(transitionClaudeEdit(again, { type: "succeeded", attempt: 1 })).toBe(again)
  expect(transitionClaudeEdit(again, { type: "succeeded", attempt: 2 })).toEqual({ status: "saved" })
})

test("a connection from before the two methods switches only once one is chosen", () => {
  expect(transitionClaudeEdit(idle, save("Home", "claude-login", "claude-login"))).toEqual({ status: "saved" })
  expect(transitionClaudeEdit(idle, save("Work", "claude-login", "claude-login"))).toMatchObject({ status: "saving" })
  expect(transitionClaudeEdit(idle, save("Home", "claude-account", "claude-login"))).toMatchObject({
    status: "switching",
    methodID: "claude-account",
  })
})

test("an unchanged name leaves without a request and an empty one is not saved", () => {
  expect(transitionClaudeEdit(idle, save("Home"))).toEqual({ status: "saved" })
  expect(transitionClaudeEdit(idle, save("  ", "claude-settings"))).toBe(idle)
})
