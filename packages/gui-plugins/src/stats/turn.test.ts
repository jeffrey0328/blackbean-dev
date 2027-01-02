import { expect, test } from "bun:test"
import type { Step } from "./calc"
import { describeTurn, groupTurns, summarizeTurns, type Marker } from "./turn"

const input = (created: number): Marker => ({ kind: "input", created })

const idle = (created: number): Marker => ({ kind: "idle", created })

function done(created: number, completed: number, output: number, extra: Partial<Step> = {}): Step {
  return {
    model: "m1",
    time: { created, streamed: completed, completed },
    tokens: { input: 0, output, reasoning: 0, cache: { read: 0, write: 0 } },
    ...extra,
  }
}

const counts = (steps: Step[], markers: Marker[]) =>
  groupTurns(steps, markers).map((turn) => [turn.startedAt, turn.steps.length])

test("each message takes the rounds up to the next one, also a message sent while the model worked", () => {
  expect(
    counts(
      [done(1000, 2000, 10), done(2500, 3000, 10), done(9000, 10_000, 10)],
      [input(0), input(2200), idle(4000), input(8000), idle(11_000)],
    ),
  ).toEqual([
    [0, 1],
    [2200, 1],
    [8000, 1],
  ])
})

test("work resumed after a rest, such as for a background result, stays with its message", () => {
  const turns = groupTurns(
    [done(1000, 3000, 20), done(60_000, 62_000, 30)],
    [input(0), idle(3500), idle(63_000)],
  )

  expect(turns).toHaveLength(1)
  // 3s of the first run and 2s of the second, without the wait between them.
  expect(describeTurn(turns[0], 100_000)).toMatchObject({ steps: 2, totalMs: 5000, generated: 50 })
})

test("a message that cost the model nothing is counted with the next one", () => {
  const failed = { ...done(1000, 1500, 0), tokens: undefined }

  expect(counts([failed, done(6000, 7000, 10)], [input(0), input(5000)])).toEqual([[0, 2]])
  expect(counts([done(6000, 7000, 10)], [input(0), input(5000)])).toEqual([[0, 1]])
})

test("a last message that cost nothing stays with the one before it", () => {
  const stopped = { ...done(6000, 6100, 0), tokens: undefined }

  expect(counts([done(1000, 2000, 10), stopped], [input(0), input(5000)])).toEqual([[0, 2]])
})

test("a subagent round joins the turn that was running when it started", () => {
  const sub = done(7500, 8500, 5, { source: "explore" })

  const turns = groupTurns(
    [done(1000, 2000, 10), done(7000, 9000, 10), sub],
    [input(0), idle(3000), input(6000), idle(10_000)],
  )

  expect(turns.map((turn) => turn.steps.length)).toEqual([1, 2])
  expect(turns[1].steps).toContain(sub)
})

test("a message with no round yet is not a turn", () => {
  expect(groupTurns([], [input(0)])).toEqual([])
})

test("a running turn counts up to now and keeps the figures of its finished rounds", () => {
  const running: Step = { model: "m1", time: { created: 3000 }, running: true }
  const [turn] = groupTurns([done(1000, 3000, 20), running], [input(0)])

  expect(describeTurn(turn, 9000)).toMatchObject({
    running: true,
    totalMs: 9000,
    generated: 20,
    phase: { kind: "waiting" },
  })
})

test("the overview counts messages, not rounds, and adds up their times", () => {
  const turns = groupTurns(
    [done(1000, 3000, 20), done(3000, 6000, 30), done(9000, 10_000, 10)],
    [input(0), idle(7000), input(8000), idle(11_000)],
  )

  expect(summarizeTurns(turns, 100_000)).toMatchObject({
    rounds: 2,
    running: 0,
    generated: 60,
    totalMs: 8000,
    avgMs: 4000,
  })
})
