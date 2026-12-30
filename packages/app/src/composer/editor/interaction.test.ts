import { expect, test } from "bun:test"
import type { ComposerSuggestion } from "../types"
import { shouldHandlePasteAsAttachment, suggestionGroup, suggestionGroupRank } from "./interaction"

test("plugin mentions head their tag's group, which sorts between agents and sessions", () => {
  const ticket: ComposerSuggestion = { id: "m1", kind: "mention", label: "Fix", tag: "Tickets" }
  const custom: ComposerSuggestion = { id: "m2", kind: "mention", label: "Other", tag: "Custom" }

  expect(suggestionGroup(ticket)).toBe("mention:Tickets")
  expect(suggestionGroupRank(suggestionGroup(ticket))).toBe(suggestionGroupRank(suggestionGroup(custom)))
  expect(suggestionGroupRank("agent")).toBeLessThan(suggestionGroupRank(suggestionGroup(ticket)))
  expect(suggestionGroupRank(suggestionGroup(ticket))).toBeLessThan(suggestionGroupRank("session"))
})

test("handles clipboard files, and native images only when the clipboard has no text", () => {
  expect(shouldHandlePasteAsAttachment(clipboard(), false)).toBe(false)
  expect(shouldHandlePasteAsAttachment(clipboard(), true)).toBe(true)
  expect(shouldHandlePasteAsAttachment(clipboard(["text/plain"]), true)).toBe(false)
  expect(shouldHandlePasteAsAttachment(clipboard([], [{ kind: "file" }]), false)).toBe(true)
})

test("pastes rich text as text even when the clipboard also carries a rendered image", () => {
  const image = [{ kind: "file" }]

  expect(shouldHandlePasteAsAttachment(clipboard(["text/plain", "text/html", "text/rtf", "Files"], image), true)).toBe(
    false,
  )
  expect(shouldHandlePasteAsAttachment(clipboard(["text/plain", "text/rtf", "Files"], image), false)).toBe(false)
  expect(shouldHandlePasteAsAttachment(clipboard(["text/html", "Files"], image), false)).toBe(true)
  expect(shouldHandlePasteAsAttachment(clipboard(["text/plain", "text/html", "Files"], image), false)).toBe(true)
  expect(shouldHandlePasteAsAttachment(clipboard(["text/plain", "Files"], image), false)).toBe(true)
})

function clipboard(types: string[] = [], items: Array<{ kind: string }> = []) {
  return { types, items }
}
