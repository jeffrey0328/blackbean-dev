import type { ConfigProvider } from "@opencode/schema/config/provider"

/**
 * The config write for some of one provider's model entries. It goes to the connection that is active when it has one,
 * since that connection's own list is the one the picker uses. `shown` names the other models the picker lists now:
 * a provider with no saved list lists every model, so a list that holds only the written models would hide the rest.
 */
export function modelListPatch(input: {
  providerID: string
  credentialID?: string
  models: Readonly<Record<string, ConfigProvider.ModelEntry | null>>
  shown?: readonly string[]
}) {
  return {
    experimental: {
      model_credential: input.credentialID,
      model_list: {
        [input.providerID]: {
          ...Object.fromEntries(
            (input.shown ?? []).filter((id) => !(id in input.models)).map((id) => [id, { visible: true }]),
          ),
          ...input.models,
        },
      },
    },
  }
}
