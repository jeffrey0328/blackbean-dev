import type { Conversation } from "./overview"

export const periods = [
  { days: 0, label: "range.all" },
  { days: 1, label: "range.day" },
  { days: 7, label: "range.week" },
  { days: 30, label: "range.month" },
  { days: 365, label: "range.year" },
] as const

type Range = { days: number; start: number; end: number }

const minute = 60_000

const day = 1440 * minute

export function recentRange(days: number, now: number): Range {
  const end = now - now % minute + minute

  return { days, start: end - days * day, end }
}

export function changeRange(range: Range, field: "start" | "end", at: number): Range {
  const { days, start, end } = range
  const limit = days * day

  if (field === "start") return { days, start: at, end: end <= at || end > at + limit ? at + limit : end }

  return { days, end: at, start: start >= at || start < at - limit ? at - limit : start }
}

export function localTime(at: number) {
  return new Date(at - new Date(at).getTimezoneOffset() * minute).toISOString().slice(0, 16)
}

export function inRange(conversations: Conversation[], range: Range) {
  if (!range.days) return conversations
  const includes = (at: number) => range.start <= at && at < range.end

  return conversations.flatMap((conversation) => {
    const rounds = conversation.rounds.filter((round) => includes(round.time.created))

    if (!rounds.length) return []

    return [{
      ...conversation,
      rounds,
      markers: conversation.markers.filter((marker) => includes(marker.created)),
      updatedAt: rounds.reduce((latest, round) => Math.max(latest, round.time.created), range.start),
    }]
  })
}
