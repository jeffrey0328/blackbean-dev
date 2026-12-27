import { expect, test } from "bun:test"
import { ModelRelay } from "@opencode/core/model-relay"
import { Model } from "@opencode/schema/model"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

test("a failed relay cannot bypass forwarding for a loopback model, even with NO_PROXY", async () => {
  const hits: string[] = []
  const origin = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      hits.push(request.url)
      return new Response("direct")
    },
  })
  const providerID = randomUUID()
  const relay = { host: "127.0.0.1", name: providerID, port: 1, proxyPort: 8888 }
  const state = await Effect.runPromise(ModelRelay.update({ action: "save", relay }))
  const serverID = state.servers.find((server) => server.name === providerID)!.id
  const bind = (enabled: boolean) =>
    Effect.runPromise(ModelRelay.update({ action: "bind", binding: { providerID, serverID, enabled } }))
  try {
    await bind(true)
    await expect(ModelRelay.send(providerID, origin.url)).rejects.toThrow("Request forwarding failed")
    expect(hits).toHaveLength(0)
    await bind(false)
    expect(await (await ModelRelay.send(providerID, origin.url)).text()).toBe("direct")
    expect(hits).toHaveLength(1)
  } finally {
    origin.stop(true)
    await bind(false)
    await Effect.runPromise(ModelRelay.update({ action: "remove", serverID }))
  }
}, 15_000)

test("providers share a server by ID; disabling one keeps the other routed and deletion is blocked", async () => {
  const relay = { name: randomUUID(), host: "studio", proxyPort: 8080 }
  const state = await Effect.runPromise(ModelRelay.update({ action: "save", relay }))
  const server = state.servers.find((item) => item.name === relay.name)
  if (!server) throw new Error("Missing relay")
  const ids = [randomUUID(), randomUUID()]
  const bind = (providerID: string, enabled: boolean) =>
    Effect.runPromise(ModelRelay.update({ action: "bind", binding: { providerID, serverID: server.id, enabled } }))
  const remove = () => Effect.runPromise(ModelRelay.update({ action: "remove", serverID: server.id }))
  await Promise.all(ids.map((id) => bind(id, true)))
  await Effect.runPromise(ModelRelay.update({ action: "save", serverID: server.id, relay: { ...relay, host: "other" } }))
  for (const id of ids) expect((await ModelRelay.read(id))?.host).toBe("other")
  await bind(ids[0], false)
  expect(await ModelRelay.read(ids[0])).toBeUndefined()
  expect((await ModelRelay.read(ids[1]))?.host).toBe("other")
  await expect(remove()).rejects.toThrow()
  await bind(ids[1], false)
  expect((await remove()).bindings.some((item) => item.serverID === server.id)).toBe(false)
})

test("only a host or alias is accepted, never a command, URL, option or invalid port", () => {
  const valid = { name: "Sample", host: "studio", proxyPort: 8080 }
  const accepts = Schema.is(Model.Relay)
  expect(accepts(valid)).toBe(true)
  for (const change of [{ host: "-V" }, { host: "ssh studio" }, { host: "https://model.test" }, { port: 0 }, { user: "-v" }, { proxyPort: 65536 }])
    expect(accepts({ ...valid, ...change })).toBe(false)
})
