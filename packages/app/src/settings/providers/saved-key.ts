import type { ConfigEntry, CredentialListOutput } from "@opencode/client/promise"
import { Predicate } from "effect"
import { projectOnlyBaseURL } from "./custom"

/**
 * A saved key can record the address it was saved for, and chats refuse to send it anywhere else. A save that moves
 * the provider to an address entered in the app writes that record again, by sending the same key back as a typed one
 * would be. Undefined when there is no record to move, or when only a project's config names the address.
 */
export async function movedKey(input: {
  credentials: () => Promise<CredentialListOutput>
  entries: readonly ConfigEntry[]
  providerID: string
  credentialID: string
  baseURL: string
}) {
  if (projectOnlyBaseURL(input.entries, input.providerID, input.baseURL)) return
  const value = (await input.credentials()).find((entry) => entry.id === input.credentialID)?.value

  if (value?.type !== "key") return
  const recorded = value.metadata?.modelBaseURL

  if (!Predicate.isString(recorded) || recorded === input.baseURL) return

  return { key: value.key, baseURL: input.baseURL }
}
