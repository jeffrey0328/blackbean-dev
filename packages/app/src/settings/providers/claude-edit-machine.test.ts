import { expect, test } from "bun:test"
import { transitionClaudeEdit, type ClaudeEditState } from "./claude-edit-machine"

const idle: ClaudeEditState = { status: "idle", attempt: 0 }

test("fetching keeps the page open and shows why it failed", () => {
  const fetching = transitionClaudeEdit(idle, { type: "fetch.requested" })

  expect(transitionClaudeEdit(fetching, { type: "fetch.requested" })).toBe(fetching)
  expect(transitionClaudeEdit(fetching, { type: "save.requested", label: "Work", current: "Home" })).toBe(fetching)
  expect(transitionClaudeEdit(fetching, { type: "succeeded", attempt: 1 })).toEqual({ status: "idle", attempt: 1 })

  const failed = transitionClaudeEdit(fetching, { type: "failed", attempt: 1, error: "not logged in" })
  expect(failed).toEqual({ status: "idle", attempt: 1, failure: { action: "fetch", error: "not logged in" } })

  const again = transitionClaudeEdit(failed, { type: "fetch.requested" })
  expect(transitionClaudeEdit(again, { type: "succeeded", attempt: 1 })).toBe(again)
})

test("saving renames, leaves once the server has the name, and stays on a failure", () => {
  const saving = transitionClaudeEdit(idle, { type: "save.requested", label: " Work ", current: "Home" })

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

test("an unchanged name leaves without a request and an empty one is not saved", () => {
  expect(transitionClaudeEdit(idle, { type: "save.requested", label: "Home", current: "Home" })).toEqual({
    status: "saved",
  })
  expect(transitionClaudeEdit(idle, { type: "save.requested", label: "  ", current: "Home" })).toBe(idle)
})
