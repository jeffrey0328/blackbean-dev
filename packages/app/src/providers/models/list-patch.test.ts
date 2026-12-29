import { expect, test } from "bun:test"
import { modelListPatch } from "./list-patch"

type Input = Parameters<typeof modelListPatch>[0]

type Expected = ReturnType<typeof modelListPatch>["experimental"]

test.each<[string, Input, Expected]>([
  [
    "a hide for the active connection names only that model",
    { providerID: "p", credentialID: "c", models: { a: { visible: false } } },
    { model_credential: "c", model_list: { p: { a: { visible: false } } } },
  ],
  [
    "a hide keeps the shown models listed when the list does not exist yet",
    { providerID: "p", credentialID: "c", models: { a: { visible: false } }, shown: ["b", "d"] },
    { model_credential: "c", model_list: { p: { b: { visible: true }, d: { visible: true }, a: { visible: false } } } },
  ],
  [
    "a written model wins over a shown one",
    { providerID: "p", models: { a: { visible: false } }, shown: ["a", "b"] },
    { model_credential: undefined, model_list: { p: { b: { visible: true }, a: { visible: false } } } },
  ],
  [
    "a deletion passes through as null",
    { providerID: "p", credentialID: "c", models: { a: null } },
    { model_credential: "c", model_list: { p: { a: null } } },
  ],
])("%s", (_name, input, expected) => {
  expect(modelListPatch(input).experimental).toEqual(expected)
})
