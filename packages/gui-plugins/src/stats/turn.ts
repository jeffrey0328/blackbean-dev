import { isFinished, isRunning, phaseOf, summarize, type Overview, type Step, type StepRow } from "./calc"

// A message of the conversation itself that bounds the count: one the person sent, or an idle marker where the model
// came to rest.
export type Marker = { kind: "input" | "idle"; created: number }

// Everything from one message of the person until their next one: the rounds of the conversation and of the subagents
// it started. `runs` are the times work began: the message, and again after each time the model came to rest.
export type Turn = { startedAt: number; steps: Step[]; runs: number[] }

export type TurnRow = StepRow & { steps: number; subagents: number }

export type TurnOverview = Overview

type Event = { at: number; marker?: Marker; step?: Step }

type Draft = Turn & { resting: boolean }

// A message that cost the model nothing before the next one is counted with that next one. Rounds without a `source`
// belong to the conversation itself; the others are subagent rounds, and join the turn that was running when they
// started.
export function groupTurns(steps: readonly Step[], markers: readonly Marker[]): Turn[] {
  const events: Event[] = [
    ...markers.map((marker) => ({ at: marker.created, marker })),
    ...steps.flatMap((step) => (step.source === undefined ? [{ at: step.time.created, step }] : [])),
  ].toSorted((a, b) => a.at - b.at)

  const turns: Draft[] = []
  let open: Draft | undefined

  const start = (at: number) => {
    open = { startedAt: at, steps: [], runs: [at], resting: false }
    turns.push(open)

    return open
  }

  events.forEach((event) => {
    if (event.marker?.kind === "idle") {
      if (open) open.resting = true

      return
    }

    if (event.marker) return void start(event.at)

    if (!event.step) return
    const turn = open ?? start(event.at)

    if (turn.resting) turn.runs.push(event.at)
    turn.resting = false
    turn.steps.push(event.step)
  })

  steps
    .filter((step) => step.source !== undefined)
    .toSorted((a, b) => a.time.created - b.time.created)
    .forEach((step) => {
      const owner = turns.findLast((turn) => turn.startedAt <= step.time.created) ?? turns.at(0)

      if (owner) return void owner.steps.push(step)
      start(step.time.created).steps.push(step)
    })

  return mergeUnused(turns).map((turn) => ({
    startedAt: turn.startedAt,
    runs: turn.runs,
    steps: turn.steps.toSorted((a, b) => a.time.created - b.time.created),
  }))
}

// A running round has not reported its usage yet, so it counts as using the model.
function usesModel(step: Step) {
  if (isRunning(step)) return true
  const tokens = step.tokens

  if (!tokens) return false

  return tokens.input + tokens.output + tokens.reasoning + tokens.cache.read + tokens.cache.write > 0
}

function mergeUnused(turns: readonly Turn[]) {
  const merged: Turn[] = []
  let waiting: Turn | undefined

  turns.forEach((turn) => {
    const joined = waiting ? join(waiting, turn) : turn

    if (!joined.steps.some(usesModel)) {
      waiting = joined

      return
    }

    merged.push(joined)
    waiting = undefined
  })

  // With no later message to join, what cost nothing stays with the turn before it.
  if (waiting) {
    const previous = merged.pop()

    merged.push(previous ? join(previous, waiting) : waiting)
  }

  return merged.filter((turn) => turn.steps.length > 0)
}

function join(first: Turn, second: Turn): Turn {
  return {
    startedAt: first.startedAt,
    steps: [...first.steps, ...second.steps],
    runs: [...first.runs, ...second.runs],
  }
}

export function describeTurn(turn: Turn, now: number): TurnRow {
  const summary = summarize(turn.steps, now)
  const running = summary.running > 0
  const measured = turn.steps.some(isFinished)
  const latest = turn.steps.findLast(isRunning)
  const own = turn.steps.filter((step) => step.source === undefined)

  return {
    model: (own.at(-1) ?? turn.steps.at(-1))?.model ?? "",
    createdAt: turn.startedAt,
    running,
    phase: latest ? phaseOf(latest) : undefined,
    totalMs: turnMs(turn, now),
    modelMs: summary.modelMs,
    toolMs: summary.toolMs,
    input: measured ? summary.input : undefined,
    generated: measured ? summary.generated : undefined,
    cacheRead: measured ? summary.cacheRead : undefined,
    cacheWrite: measured ? summary.cacheWrite : undefined,
    hitRate: summary.hitRate,
    tokensPerSecond: summary.tokensPerSecond,
    steps: turn.steps.length,
    subagents: summary.subRounds,
  }
}

// Token totals and the rate add up the rounds, so they are the same as without grouping. The counts and the time are
// per turn.
export function summarizeTurns(turns: readonly Turn[], now: number): TurnOverview {
  const summary = summarize(
    turns.flatMap((turn) => turn.steps),
    now,
  )

  const totalMs = turns.reduce((total, turn) => total + (turnMs(turn, now) ?? 0), 0)

  return {
    ...summary,
    rounds: turns.length,
    running: turns.filter((turn) => turn.steps.some(isRunning)).length,
    totalMs,
    avgMs: turns.length === 0 ? undefined : totalMs / turns.length,
  }
}

// The time the model was at work, without the waits while it rested for a background result or the next message.
function turnMs(turn: Turn, now: number) {
  const spans = turn.runs.flatMap((start, index) => {
    const next = turn.runs[index + 1] ?? Number.POSITIVE_INFINITY
    const steps = turn.steps.filter((step) => step.time.created >= start && step.time.created < next)

    if (steps.some(isRunning)) return [now - start]

    const ends = steps.flatMap((step) => (step.time.completed === undefined ? [] : [step.time.completed]))

    if (ends.length === 0) return []

    return [Math.min(Math.max(...ends), next) - start]
  })

  if (spans.length === 0) return undefined

  return spans.reduce((total, span) => total + span, 0)
}
