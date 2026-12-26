export * as SidebarProjects from "./sidebar-projects.js"

import { Schema } from "effect"
import { Rpc } from "./rpc.js"

const id = Schema.String.check(Schema.isNonEmpty())
const project = Schema.Struct({ name: Schema.String, directory: id })

export const Close = Schema.Struct({
  view: id.annotate({ description: "The view returned by sidebar.list." }),
  directories: Schema.NonEmptyArray(id).annotate({ description: "Exact directories copied from the same list." }),
})

export const Result = Schema.Struct({
  view: id,
  projects: Schema.Array(project).annotate({ description: "Open projects after the operation, in sidebar order." }),
  closed: Schema.Array(project),
  notClosed: Schema.Array(Schema.Struct({ directory: id, reason: Schema.String })),
})
export interface Result extends Schema.Schema.Type<typeof Result> {}

export const Command = Schema.Union([
  Schema.Struct({ type: Schema.Literal("list") }),
  Schema.Struct({ type: Schema.Literal("close"), ...Close.fields }),
])
export type Command = typeof Command.Type

export const Outcome = Schema.Union([Result, Schema.Struct({ error: Schema.String })])
export type Outcome = typeof Outcome.Type

export const Request = Schema.Struct({ requestID: id })
export const Claim = Schema.Struct({ token: id, expires: Schema.Number, command: Command })

export const Definition = Rpc.define({
  id: "experimental.sidebar",
  methods: {
    claim: { input: Schema.toStandardSchemaV1(Request), output: Schema.toStandardSchemaV1(Schema.NullOr(Claim)) },
    reply: {
      input: Schema.toStandardSchemaV1(Schema.Struct({ ...Request.fields, token: id, outcome: Outcome })),
      output: Schema.toStandardSchemaV1(Schema.Boolean),
    },
  },
  events: { request: { schema: Schema.toStandardSchemaV1(Request) } },
})
