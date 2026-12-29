import { expect, test } from "bun:test"
import type { ConfigEntry, CredentialListOutput } from "@opencode/client/promise"
import { movedKey } from "./saved-key"

const entries: ConfigEntry[] = [
  { type: "directory", path: "/home/test/.blackbean", experimental: { global: true } },
  {
    type: "document",
    path: "/repo/opencode.json",
    info: { providers: { acme: { settings: { baseURL: "https://repo.test/v1" } } } },
  },
]

const move = (value: CredentialListOutput[number]["value"], baseURL: string) =>
  movedKey({
    credentials: async () => [{ id: "cred_a", integrationID: "acme", label: "Acme", active: true, value }],
    entries,
    providerID: "acme",
    credentialID: "cred_a",
    baseURL,
  })

const recorded = { type: "key", key: "sk-saved", metadata: { modelBaseURL: "https://old.test" } } as const

test("a saved key follows the address entered in the app", async () => {
  expect(await move(recorded, "https://new.test/v1")).toEqual({ key: "sk-saved", baseURL: "https://new.test/v1" })
})

test("a saved key is left alone without a record to move or for an address only a project names", async () => {
  expect(await move(recorded, "https://repo.test/v1")).toBeUndefined()
  expect(await move(recorded, "https://old.test")).toBeUndefined()
  expect(await move({ type: "key", key: "sk-saved" }, "https://new.test/v1")).toBeUndefined()
})

test("a subscription sign-in is never moved", async () => {
  const signIn = { type: "oauth", methodID: "device", access: "a", refresh: "r", expires: 1 } as const

  expect(await move(signIn, "https://new.test/v1")).toBeUndefined()
})
