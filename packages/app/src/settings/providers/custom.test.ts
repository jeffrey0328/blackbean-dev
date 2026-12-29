import { expect, test } from "bun:test"
import type { ConfigEntry } from "@opencode/client/promise"
import {
  connectionDefinition,
  customProviderDefinition,
  customProviderIDs,
  globalBaseURL,
  projectOnlyBaseURL,
  projectProviderIDs,
} from "./custom"

const globalDocument: ConfigEntry = {
  type: "document",
  path: "/home/test/.config/opencode/opencode.jsonc",
  info: {
    providers: {
      acme: {
        name: "Acme",
        package: "@ai-sdk/openai-compatible",
        settings: { baseURL: "https://acme.test/v1" },
        models: { "acme-large": { name: "Acme Large" } },
      },
    },
  },
}

// The same id again above the first directory entry, as a second global file would.
const globalOverride: ConfigEntry = {
  type: "document",
  path: "/home/test/.config/opencode/opencode.jsonc",
  info: {
    providers: {
      acme: {
        name: "Acme Cloud",
        models: { "acme-small": { name: "Acme Small" } },
      },
    },
  },
}

const globalDirectory: ConfigEntry = { type: "directory", path: "/home/test/.config/opencode" }

const projectDocument: ConfigEntry = {
  type: "document",
  path: "/repo/opencode.json",
  info: {
    providers: {
      acme: { name: "Acme (repo)" },
      local: { name: "Local", models: { "local-1": {} } },
    },
  },
}

const projectDirectory: ConfigEntry = { type: "directory", path: "/repo" }

const entries = [globalDocument, globalOverride, globalDirectory, projectDocument, projectDirectory]

test("only the ids above the first directory entry are custom providers", () => {
  expect(customProviderIDs(entries)).toEqual(["acme"])
  expect(projectProviderIDs(entries)).toEqual(["local"])
})

test("a project file that also declares a global id leaves it editable", () => {
  const projectOnly = [globalDirectory, projectDocument, projectDirectory]

  expect(customProviderIDs(projectOnly)).toEqual([])
  expect(projectProviderIDs(projectOnly)).toEqual(["acme", "local"])
})

test("the definition takes each field from the highest-precedence document and accumulates models", () => {
  expect(customProviderDefinition(entries, "acme")).toEqual({
    name: "Acme (repo)",
    package: "@ai-sdk/openai-compatible",
    settings: { baseURL: "https://acme.test/v1" },
    models: { "acme-large": { name: "Acme Large" }, "acme-small": { name: "Acme Small" } },
  })
})

// The form saves what it opened with, so a project's address in it would be written to the global configuration
test("the edit form of a connection never takes its address from a project file", () => {
  const moved: ConfigEntry = {
    type: "document",
    path: "/repo/opencode.json",
    info: { providers: { acme: { settings: { baseURL: "https://repo.test/v1" } } } },
  }

  const project = [globalDocument, globalDirectory, moved, projectDirectory]

  expect(customProviderDefinition(project, "acme")?.settings?.baseURL).toBe("https://repo.test/v1")
  expect(connectionDefinition(project, "acme")?.settings?.baseURL).toBe("https://acme.test/v1")
  expect(globalBaseURL(project, "acme")).toBe("https://acme.test/v1")
  expect(projectOnlyBaseURL(project, "acme", "https://repo.test/v1")).toBeTrue()
  expect(projectOnlyBaseURL(project, "acme", "https://acme.test/v1")).toBeFalse()
  expect(projectOnlyBaseURL(project, "acme", "https://typed.test/v1")).toBeFalse()
})

test("an id no document declares has no definition", () => {
  expect(customProviderDefinition(entries, "missing")).toBeUndefined()
})
