import { createKeyed, type ServerRef } from "@opencode/plugin/gui"

type Source = { data: ServerRef["data"]; location?: Parameters<ServerRef["data"]["location"]["provider"]["list"]>[0] }

/** The name a provider id shows under, read from the location's provider list; the id until it is listed. */
export function createProviderNames(source: () => Source | undefined) {
  createKeyed(source, (current) => void current.data.location.provider.sync(current.location).catch(() => undefined), {
    equals: (previous, next) =>
      previous?.data === next?.data && previous?.location?.directory === next?.location?.directory,
  })

  return (id: string) => {
    const current = source()
    const providers = current?.data.location.provider.list(current.location)

    return providers?.find((provider) => provider.id === id)?.name ?? id
  }
}
