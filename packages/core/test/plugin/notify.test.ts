import { describe, expect } from "bun:test"
import { AppNodeBuilder } from "@opencode/core/effect/app-node-builder"
import { Bus } from "@opencode/core/bus"
import { Config } from "@opencode/core/config"
import { Database } from "@opencode/core/database/database"
import { Location } from "@opencode/core/location"
import { NotifyPlugin } from "@opencode/core/plugin/notify"
import { Project } from "@opencode/core/project"
import { AbsolutePath } from "@opencode/core/schema"
import { Session } from "@opencode/core/session"
import { Directory, Document, Info } from "@opencode/schema/config"
import { Form } from "@opencode/schema/form"
import { Money } from "@opencode/schema/money"
import { Permission } from "@opencode/schema/permission"
import { SessionID } from "@opencode/schema/session-id"
import { SessionEvent } from "@opencode/schema/session-event"
import { LayerNode } from "@opencode/util/effect/layer-node"
import { DateTime, Deferred, Effect, Exit, Layer, Ref, Schema, Scope, Stream } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestDatabase } from "../lib/database"
import { testEffect } from "../lib/effect"
import { location } from "../fixture/location"
import { host } from "./host"

const it = testEffect(
  Layer.mergeAll(
    AppNodeBuilder.build(LayerNode.group([Database.node, Bus.node]), [TestDatabase.replacement]),
    FetchHttpClient.layer,
  ),
)
const message = Schema.Struct({ content: Schema.Struct({ text: Schema.String }) })

describe("NotifyPlugin", () => {
  it.live("posts session completion and requests to the global URL using live events", () =>
    Effect.gen(function* () {
      const bus = yield* Bus.Service
      const received = yield* Deferred.make<void>()
      const messages: unknown[] = []
      const server = yield* Effect.acquireRelease(
        Effect.sync(() =>
          Bun.serve({
            hostname: "127.0.0.1",
            port: 0,
            async fetch(request) {
              messages.push(await request.json())
              if (messages.length === 3) Effect.runSync(Deferred.succeed(received, undefined))
              return new Response("ok")
            },
          }),
        ),
        (server) => Effect.sync(() => server.stop(true)),
      )
      const global = AbsolutePath.make("C:/notify-global")
      const entries = [
        new Directory({ type: "directory", path: global, experimental: { global: true } }),
        new Document({
          type: "document",
          path: AbsolutePath.make("C:/notify-global/blackbean.json"),
          info: new Info({ experimental: { extensions: { "blackbean.notify": { url: server.url.href } } } }),
        }),
        new Document({
          type: "document",
          path: AbsolutePath.make("C:/project/blackbean.json"),
          info: new Info({ experimental: { extensions: { "blackbean.notify": { url: "http://127.0.0.1:1" } } } }),
        }),
      ]
      const sessionID = SessionID.make("ses_notify")
      yield* NotifyPlugin.Plugin.effect(
        host({
          session: {
            get: () =>
              Effect.succeed(
                Session.Info.make({
                  id: sessionID,
                  title: "整理项目",
                  projectID: Project.ID.global,
                  cost: Money.USD.zero,
                  tokens: { input: 0, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
                  time: { created: DateTime.makeUnsafe(0), updated: DateTime.makeUnsafe(0) },
                  location: Location.Ref.make({ directory: AbsolutePath.make("C:/project") }),
                }),
              ),
          },
          event: {
            subscribe: () =>
              bus.subscribe([
                SessionEvent.Execution.Started,
                SessionEvent.Execution.Succeeded,
                Permission.Event.Asked,
                Permission.Event.Replied,
                Form.Event.Created,
                Form.Event.Replied,
                Form.Event.Cancelled,
              ]),
          },
        }),
      ).pipe(Effect.provide(Config.testLayer(entries)))
      const permission = { id: Permission.ID.make("per_notify"), sessionID, action: "shell", resources: [] }
      const form = {
        id: Form.ID.make("frm_notify"),
        sessionID,
        title: "Question",
        fields: [{ key: "answer", type: "string" as const }] as const,
        metadata: { kind: "question" },
      }
      yield* bus.publish(SessionEvent.Execution.Succeeded, { sessionID })
      yield* bus.publish(SessionEvent.Execution.Succeeded, { sessionID })
      yield* bus.publish(Permission.Event.Asked, permission)
      yield* bus.publish(Permission.Event.Asked, permission)
      yield* bus.publish(Form.Event.Created, { form })
      yield* bus.publish(Form.Event.Created, { form })
      yield* Deferred.await(received).pipe(Effect.timeout("10 seconds"))
      expect(messages).toHaveLength(3)
      expect(messages).toEqual(
        expect.arrayContaining(
          ["会话已完成", "等待权限确认", "等待回答问题"].map((text) => ({
            msg_type: "text",
            content: { text: `BlackBean：${text}\n会话：整理项目\n会话 ID：${sessionID}` },
          })),
        ),
      )
    }),
  )

  it.live("isolates failed delivery and only notifies the event's location", () =>
    Effect.gen(function* () {
      const bus = yield* Bus.Service
      const first = yield* Deferred.make<void>()
      const second = yield* Deferred.make<void>()
      const messages: string[] = []
      const server = yield* Effect.acquireRelease(
        Effect.sync(() =>
          Bun.serve({
            hostname: "127.0.0.1",
            port: 0,
            async fetch(request) {
              const body = Schema.decodeUnknownSync(message)(await request.json())
              messages.push(body.content.text)
              if (body.content.text.includes("ses_location_a")) {
                Effect.runSync(Deferred.succeed(first, undefined))
                return new Response("failed", { status: 500 })
              }
              Effect.runSync(Deferred.succeed(second, undefined))
              return new Response("ok")
            },
          }),
        ),
        (server) => Effect.sync(() => server.stop(true)),
      )
      const entries = [
        new Directory({ type: "directory", path: AbsolutePath.make("C:/notify"), experimental: { global: true } }),
        new Document({
          type: "document",
          path: AbsolutePath.make("C:/notify/blackbean.json"),
          info: new Info({ experimental: { extensions: { "blackbean.notify": { url: server.url.href } } } }),
        }),
      ]
      const a = location({ directory: AbsolutePath.make("C:/project-a") })
      const b = location({ directory: AbsolutePath.make("C:/project-b") })
      const makeHost = () =>
        host({
          event: {
            subscribe: () => bus.subscribe([Permission.Event.Asked]),
          },
          session: { get: () => Effect.fail(new Error("not found")) },
        })
      for (const current of [a, b]) {
        yield* NotifyPlugin.Plugin.effect(makeHost()).pipe(
          Effect.provide(Config.testLayer(entries)),
          Effect.provideService(Location.Service, current),
        )
      }
      yield* bus.publish(
        Permission.Event.Asked,
        {
          id: Permission.ID.make("per_first"),
          sessionID: SessionID.make("ses_location_a"),
          action: "shell",
          resources: [],
        },
        { location: { directory: a.directory } },
      )
      yield* Deferred.await(first).pipe(Effect.timeout("10 seconds"))
      yield* bus.publish(
        Permission.Event.Asked,
        {
          id: Permission.ID.make("per_second"),
          sessionID: SessionID.make("ses_location_b"),
          action: "shell",
          resources: [],
        },
        { location: { directory: b.directory } },
      )
      yield* Deferred.await(second).pipe(Effect.timeout("10 seconds"))
      expect(messages).toEqual([
        "BlackBean：等待权限确认\n会话：ses_location_a",
        "BlackBean：等待权限确认\n会话：ses_location_b",
      ])
    }),
  )

  it.live("does not use a project URL and unsubscribes on close", () =>
    Effect.gen(function* () {
      const bus = yield* Bus.Service
      const checked = yield* Deferred.make<void>()
      const received = yield* Deferred.make<void>()
      const messages: string[] = []
      const server = yield* Effect.acquireRelease(
        Effect.sync(() =>
          Bun.serve({
            hostname: "127.0.0.1",
            port: 0,
            async fetch(request) {
              const body = Schema.decodeUnknownSync(message)(await request.json())
              messages.push(body.content.text)
              Effect.runSync(Deferred.succeed(received, undefined))
              return new Response("ok")
            },
          }),
        ),
        (server) => Effect.sync(() => server.stop(true)),
      )
      const global = AbsolutePath.make("C:/notify")
      const root = new Directory({ type: "directory", path: global, experimental: { global: true } })
      const project = new Document({
        type: "document",
        path: AbsolutePath.make("C:/project/blackbean.json"),
        info: new Info({ experimental: { extensions: { "blackbean.notify": { url: server.url.href } } } }),
      })
      const document = new Document({
        type: "document",
        path: AbsolutePath.make("C:/notify/blackbean.json"),
        info: new Info({ experimental: { extensions: { "blackbean.notify": { url: server.url.href } } } }),
      })
      const entries = yield* Ref.make([root, project])
      const config = Config.Service.of({
        entries: () => Deferred.succeed(checked, undefined).pipe(Effect.andThen(Ref.get(entries))),
        changes: () => Stream.never,
      })
      const scoped = yield* Scope.make()
      const pluginHost = () =>
        host({
          event: { subscribe: () => bus.subscribe([Permission.Event.Asked]) },
          session: { get: () => Effect.fail(new Error("not found")) },
        })
      yield* NotifyPlugin.Plugin.effect(pluginHost()).pipe(
        Scope.provide(scoped),
        Effect.provideService(Config.Service, config),
      )
      const publish = (id: string) =>
        bus.publish(Permission.Event.Asked, {
          id: Permission.ID.make(id),
          sessionID: SessionID.make(`ses_${id}`),
          action: "shell",
          resources: [],
        })
      yield* publish("per_no_url")
      yield* Deferred.await(checked).pipe(Effect.timeout("10 seconds"))
      yield* Scope.close(scoped, Exit.void)
      yield* Ref.set(entries, [root, document])
      yield* publish("per_after_close")
      yield* NotifyPlugin.Plugin.effect(pluginHost()).pipe(Effect.provide(Config.testLayer([root, document])))
      yield* publish("per_marker")
      yield* Deferred.await(received).pipe(Effect.timeout("10 seconds"))
      expect(messages).toEqual(["BlackBean：等待权限确认\n会话：ses_per_marker"])
    }),
  )
})
