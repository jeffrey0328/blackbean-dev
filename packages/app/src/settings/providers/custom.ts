import type { ConfigEntry } from "@opencode/client/promise"
import { connectionModels } from "./model-parameters"

type ConfigDocument = Extract<ConfigEntry, { type: "document" }>

/** One `providers` entry of a configuration document, as the server sends it. */
export type CustomProviderInfo = NonNullable<ConfigDocument["info"]["providers"]>[string]

function documents(entries: readonly ConfigEntry[]) {
  return entries.filter((entry): entry is ConfigDocument => entry.type === "document")
}

/**
 * Provider ids declared at the global level: the documents above the first directory entry, which is where a config
 * patch writes. An id declared only in a project file is not one of these, since no patch reaches that file.
 */
export function customProviderIDs(entries: readonly ConfigEntry[]) {
  return [...new Set(documents(globalEntries(entries)).flatMap((entry) => Object.keys(entry.info.providers ?? {})))]
}

/** Provider ids only a project file declares, which this page can show but never edit. */
export function projectProviderIDs(entries: readonly ConfigEntry[]) {
  const global = new Set(customProviderIDs(entries))

  return [...new Set(documents(entries).flatMap((entry) => Object.keys(entry.info.providers ?? {})))].filter(
    (id) => !global.has(id),
  )
}

/**
 * What every document says about `providers[id]`, each field from the highest-precedence document that sets it.
 * Models accumulate per model id, the way the server folds them.
 */
export function customProviderDefinition(entries: readonly ConfigEntry[], id: string): CustomProviderInfo | undefined {
  const declared = documents(entries).flatMap((entry) => {
    const info = entry.info.providers?.[id]

    return info ? [info] : []
  })

  if (declared.length === 0) return undefined

  // A later document outranks an earlier one, and models accumulate per model id the way the server folds them.
  const merged: CustomProviderInfo = Object.assign({}, ...declared)
  const models = declared.flatMap((info) => Object.entries(info.models ?? {}))

  return models.length ? { ...merged, models: Object.fromEntries(models) } : merged
}

// The documents above the first directory entry, which is where a config patch writes.
function globalEntries(entries: readonly ConfigEntry[]) {
  const boundary = entries.findIndex((entry) => entry.type === "directory")

  return boundary === -1 ? entries : entries.slice(0, boundary)
}

/** The address the global configuration gives `providers[id]`. */
export function globalBaseURL(entries: readonly ConfigEntry[], id: string) {
  return customProviderDefinition(globalEntries(entries), id)?.settings?.baseURL
}

/**
 * Whether only a project's config names this address. A saved key is never moved to such an address, since nobody
 * entered it in the app.
 */
export function projectOnlyBaseURL(entries: readonly ConfigEntry[], id: string, baseURL: string) {
  const names = (list: readonly ConfigEntry[]) =>
    documents(list).some((entry) => entry.info.providers?.[id]?.settings?.baseURL === baseURL)

  return names(entries) && !names(globalEntries(entries))
}

/**
 * The provider as the edit form of one connection shows it. Its address is the connection's, or else the global one,
 * so that saving the form cannot write back an address a project's config gave.
 */
export function connectionDefinition(entries: readonly ConfigEntry[], id: string, credentialID?: string) {
  const definition = customProviderDefinition(entries, id)
  const scoped = connectionModels(entries, credentialID, id)

  if (!definition) return

  const settings = { ...definition.settings }
  delete settings.baseURL
  const baseURL = scoped ? scoped.base_url : globalBaseURL(entries, id)

  if (baseURL !== undefined) settings.baseURL = baseURL

  if (scoped) return { ...definition, models: scoped.models ?? {}, settings }

  return { ...definition, settings }
}
