import { expect, test } from "bun:test"
import { transitionClaudeConnection, type ClaudeConnectionState } from "./claude-connection-machine"

const idle: ClaudeConnectionState = { status: "idle", attempt: 0 }

test("one switch runs at a time, and only its own result ends it", () => {
  const switching = transitionClaudeConnection(idle, { type: "method.selected", methodID: "claude-settings" })

  expect(switching).toEqual({ status: "switching", attempt: 1, methodID: "claude-settings" })
  expect(transitionClaudeConnection(switching, { type: "method.selected", methodID: "claude-account" })).toBe(switching)
  expect(transitionClaudeConnection(switching, { type: "switch.succeeded", attempt: 0 })).toBe(switching)

  const failed = transitionClaudeConnection(switching, { type: "switch.failed", attempt: 1, error: "no relay" })
  expect(failed).toEqual({ status: "idle", attempt: 1, error: "no relay" })

  const again = transitionClaudeConnection(failed, { type: "method.selected", methodID: "claude-settings" })
  expect(transitionClaudeConnection(again, { type: "switch.succeeded", attempt: 2 })).toEqual({
    status: "idle",
    attempt: 2,
  })
})

test("a result after the page is left changes nothing", () => {
  const switching = transitionClaudeConnection(idle, { type: "method.selected", methodID: "claude-settings" })
  const disposed = transitionClaudeConnection(switching, { type: "disposed" })

  expect(transitionClaudeConnection(disposed, { type: "switch.failed", attempt: 1, error: "late" })).toBe(disposed)
})
