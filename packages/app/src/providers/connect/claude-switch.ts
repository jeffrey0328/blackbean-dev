import { dict as en } from "@/runtime/i18n/en"
import type { useLanguage } from "@/runtime/i18n/language"
import type { ServerApi } from "@/runtime/server/api"
import { providerAccounts, type ProviderAccount } from "@/settings/providers/accounts"
import { CLAUDE_AGENT_INTEGRATION, CLAUDE_CHECK_TIMEOUT_MS, claudeAgentMethodCopy } from "./dialog-machine"

/** What replacing the Claude Agent connection asks of the server. */
export type ClaudeServer = {
  /** The saved connections, the one in use first. */
  readonly list: () => Promise<readonly ProviderAccount[]>
  readonly connect: (methodID: string, label: string | undefined) => Promise<void>
  /** Has the server ask `claude` about the connection in use; rejects with the reason it cannot be used. */
  readonly check: () => Promise<void>
  readonly remove: (credentialID: string) => Promise<void>
  readonly activate: (credentialID: string) => Promise<void>
}

/** A check can wait behind the one the server starts by itself when the connection is saved. */
export const CLAUDE_SWITCH_CHECK_TIMEOUT_MS = 2 * CLAUDE_CHECK_TIMEOUT_MS

export function claudeServer(api: ServerApi, location: { directory: string } | undefined): ClaudeServer {
  return {
    list: () =>
      api.integration
        .get({ integrationID: CLAUDE_AGENT_INTEGRATION, location }, { signal: AbortSignal.timeout(15_000) })
        .then((response) => providerAccounts(response.data)),
    connect: (methodID, label) =>
      api.integration.connect.external(
        { integrationID: CLAUDE_AGENT_INTEGRATION, methodID, location, label },
        { signal: AbortSignal.timeout(15_000) },
      ),
    check: () =>
      api.experimental.model
        .discover(
          { providerID: CLAUDE_AGENT_INTEGRATION, location },
          { signal: AbortSignal.timeout(CLAUDE_SWITCH_CHECK_TIMEOUT_MS) },
        )
        .then(() => undefined),
    remove: (credentialID) => api.credential.remove({ credentialID }),
    activate: (credentialID) => api.credential.activate({ credentialID }),
  }
}

/** The names a connection gets when the person did not choose one. */
export function claudeDefaultNames(language: ReturnType<typeof useLanguage>) {
  return ["claude-account", "claude-settings"].flatMap((id) => {
    const copy = claudeAgentMethodCopy(id)

    return copy ? [language.t(copy.label), en[copy.label]] : []
  })
}

/**
 * Claude Agent keeps one connection. Saves one made by `methodID` and checks it before removing the others; a failed
 * check removes the new one again and leaves the others as they were.
 */
export async function replaceClaudeConnection(
  server: ClaudeServer,
  input: {
    methodID: string
    label: string | undefined
    defaultNames: readonly string[]
    /** A name the person typed along with the change. */
    name?: string
  },
) {
  const before = await server.list()
  const current = before[0]
  // A name the person chose stays. A default one says which method made the connection, so it follows the new method.
  const chosen = current && !input.defaultNames.includes(current.label) && !/^Claude Agent( \d+)?$/.test(current.label)

  await server.connect(input.methodID, input.name ?? (chosen ? current.label : input.label))
  const added = (await server.list()).find((account) => !before.some((item) => item.id === account.id))

  if (!added) throw new Error("The Claude Agent connection was not saved.")

  await server.check().catch(async (error) => {
    await server.remove(added.id)

    // Removing the connection in use selects the newest one left, which need not be the one used before.
    if (current) await server.activate(current.id)
    throw error
  })

  for (const account of before) await server.remove(account.id)
}
