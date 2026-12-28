import { expect, test } from "bun:test"
import type { SessionInfo } from "@opencode/client/promise"
import { ServerConnection } from "@/runtime/server/registry"
import {
  INITIAL_SESSION_UI_NAVIGATE_STATE,
  transitionSessionUINavigate,
  type SessionUINavigateEvent,
  type SessionUINavigateTransition,
} from "./session-ui-navigate-machine"

const server = ServerConnection.Key.make("sidecar")

const parent = { server, sessionID: "ses_parent" }

/* oxlint-disable anti-slop/require-safety-comment-for-type-assertion -- the machine passes the session through untouched */
const linked = { id: "ses_linked", time: { created: 1 } } as SessionInfo

function replay(events: SessionUINavigateEvent[]) {
  return events.reduce<SessionUINavigateTransition[]>((steps, event) => {
    steps.push(transitionSessionUINavigate(steps.at(-1)?.state ?? INITIAL_SESSION_UI_NAVIGATE_STATE, event))

    return steps
  }, [])
}

test("a child opens immediately and a pending link cannot take its place", () => {
  const [, child, late] = replay([
    { type: "referenced.requested", origin: parent, targetSessionID: linked.id },
    { type: "child.requested", origin: parent, targetSessionID: "ses_child" },
    { type: "referenced.resolved", attempt: 1, session: linked },
  ])

  expect(child?.effects).toEqual([
    { type: "referenced.abort", attempt: 1 },
    { type: "child.navigate", origin: parent, targetSessionID: "ses_child" },
  ])
  expect(late?.effects).toEqual([])
})

test.each<[string, SessionUINavigateEvent]>([
  ["switching tabs", { type: "origin.changed", origin: { server, sessionID: "ses_other" } }],
  ["leaving the session screen", { type: "disposed" }],
])("%s while a link resolves drops the late result", (_name, leave) => {
  const [, abort, lateLink] = replay([
    { type: "referenced.requested", origin: parent, targetSessionID: linked.id },
    leave,
    { type: "referenced.resolved", attempt: 1, session: linked },
  ])

  expect(abort?.effects).toEqual([{ type: "referenced.abort", attempt: 1 }])
  expect(lateLink?.state).toBe(abort!.state)
  expect(lateLink?.effects).toEqual([])
})

test("a repeat click joins the request in flight, and the session on screen needs none", () => {
  const [first, repeat] = replay([
    { type: "referenced.requested", origin: parent, targetSessionID: linked.id },
    { type: "referenced.requested", origin: parent, targetSessionID: linked.id },
  ])

  const [self] = replay([{ type: "child.requested", origin: parent, targetSessionID: parent.sessionID }])

  expect(repeat?.state).toBe(first!.state)
  expect(repeat?.effects).toEqual([])
  expect(self?.state).toBe(INITIAL_SESSION_UI_NAVIGATE_STATE)
})

test("a newer link aborts the older lookup", () => {
  const [, second] = replay([
    { type: "referenced.requested", origin: parent, targetSessionID: "ses_old" },
    { type: "referenced.requested", origin: parent, targetSessionID: linked.id },
  ])

  expect(second?.effects).toEqual([
    { type: "referenced.abort", attempt: 1 },
    { type: "referenced.lookup", attempt: 2, targetSessionID: linked.id },
  ])
})

test("a link opens a found session, says not found for a missing one, and reports a failed request", () => {
  const requested: SessionUINavigateEvent = { type: "referenced.requested", origin: parent, targetSessionID: linked.id }
  const [, opened] = replay([requested, { type: "referenced.resolved", attempt: 1, session: linked }])
  const [, missing] = replay([requested, { type: "referenced.missing", attempt: 1 }])
  const [, failed] = replay([requested, { type: "referenced.failed", attempt: 1, cause: "500" }])

  expect(opened?.effects).toEqual([{ type: "referenced.open", server, session: linked }])
  expect(missing?.effects).toEqual([{ type: "toast.not-found" }])
  expect(failed?.effects).toEqual([{ type: "toast.request-failed", cause: "500" }])
  expect([opened, missing, failed].map((step) => step?.state)).toEqual([
    { status: "idle", attempt: 1 },
    { status: "idle", attempt: 1 },
    { status: "idle", attempt: 1 },
  ])
})
