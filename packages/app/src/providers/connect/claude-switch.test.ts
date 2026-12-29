import { expect, test } from "bun:test"
import type { ProviderAccount } from "@/settings/providers/accounts"
import { replaceClaudeConnection, type ClaudeServer } from "./claude-switch"

const defaultNames = ["Claude account", "Claude settings file"]

// Keeps connections the way the server does: a saved one is in use, and removing the one in use selects the newest.
function server(initial: { id: string; label: string }[], check: () => Promise<void>) {
  const state = { accounts: initial.map((item) => account(item.id, item.label)), created: 0 }

  const use = (id: string) => {
    state.accounts = [...state.accounts].sort((a, b) => Number(b.id === id) - Number(a.id === id))
  }

  const port: ClaudeServer = {
    list: async () => state.accounts,
    connect: async (_, label) => {
      const id = `cred_new_${++state.created}`
      state.accounts = [account(id, label ?? "Claude Agent"), ...state.accounts]
    },
    check,
    remove: async (id) => {
      state.accounts = state.accounts.filter((item) => item.id !== id)
    },
    activate: async (id) => use(id),
  }

  return { port, names: () => state.accounts.map((item) => [item.id, item.label]) }
}

function account(id: string, label: string): ProviderAccount {
  // SAFETY: the branded ID is an opaque string to the switch.
  return { type: "credential", id: id as ProviderAccount["id"], label, method: "external" }
}

const replace = (port: ClaudeServer) =>
  replaceClaudeConnection(port, { methodID: "claude-settings", label: "Claude settings file", defaultNames })

test("a checked connection is the only one left and takes its method's name", async () => {
  const claude = server(
    [
      { id: "cred_a", label: "Claude account" },
      { id: "cred_b", label: "Claude Agent 2" },
    ],
    async () => undefined,
  )

  await replace(claude.port)

  expect(claude.names()).toEqual([["cred_new_1", "Claude settings file"]])
})

test("a name the person chose stays on the new connection", async () => {
  const claude = server([{ id: "cred_a", label: "Work" }], async () => undefined)

  await replace(claude.port)

  expect(claude.names()).toEqual([["cred_new_1", "Work"]])
})

test("a name typed with the change goes to the new connection", async () => {
  const claude = server([{ id: "cred_a", label: "Work" }], async () => undefined)

  await replaceClaudeConnection(claude.port, {
    methodID: "claude-settings",
    label: "Claude settings file",
    defaultNames,
    name: "Office",
  })

  expect(claude.names()).toEqual([["cred_new_1", "Office"]])
})

test("a failed check leaves the connections and the one in use as they were", async () => {
  const claude = server(
    [
      { id: "cred_a", label: "Claude account" },
      { id: "cred_b", label: "Work" },
    ],
    () => Promise.reject(new Error("no relay")),
  )

  await expect(replace(claude.port)).rejects.toThrow("no relay")
  expect(claude.names()).toEqual([
    ["cred_a", "Claude account"],
    ["cred_b", "Work"],
  ])
})
