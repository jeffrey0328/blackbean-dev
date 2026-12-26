export * as NotifyPlugin from "./notify.js"

import { define } from "@opencode/plugin/effect/plugin"
import { Effect, Option, Schema, Scope, Stream } from "effect"
import { HttpClient, HttpClientRequest } from "effect/http"
import { SessionID } from "@opencode/schema/session-id"
import { Config } from "../config.js"

export const Plugin = define<Config.Service | HttpClient.HttpClient | Scope.Scope>({
  id: "blackbean.notify",
  effect: Effect.fn("NotifyPlugin")(function* (ctx) {
    const config = yield* Config.Service
    const http = yield* HttpClient.HttpClient
    const scope = yield* Scope.Scope
    const terminal = new Set<string>()
    const permissions = new Set<string>()
    const forms = new Set<string>()

    yield* ctx.event
      .subscribe({
        types: [
          "session.execution.started",
          "session.execution.succeeded",
          "permission.asked",
          "permission.replied",
          "form.created",
          "form.replied",
          "form.cancelled",
        ],
      })
      .pipe(
        Stream.runForEach((event) =>
          Effect.gen(function* () {
            if (event.type === "session.execution.started") {
              terminal.delete(event.data.sessionID)
              return
            }
            if (event.type === "permission.replied") {
              permissions.delete(event.data.requestID)
              return
            }
            if (event.type === "form.replied" || event.type === "form.cancelled") {
              forms.delete(event.data.id)
              return
            }
            const notification =
              event.type === "session.execution.succeeded"
                ? { id: event.data.sessionID, sessionID: event.data.sessionID, seen: terminal, text: "会话已完成" }
                : event.type === "permission.asked"
                  ? { id: event.data.id, sessionID: event.data.sessionID, seen: permissions, text: "等待权限确认" }
                  : event.data.form.metadata?.kind === "question"
                    ? {
                        id: event.data.form.id,
                        sessionID: event.data.form.sessionID,
                        seen: forms,
                        text: "等待回答问题",
                      }
                    : undefined
            if (!notification || notification.seen.has(notification.id)) return
            notification.seen.add(notification.id)
            yield* Effect.gen(function* () {
              const url = Config.extensions(yield* config.entries())["blackbean.notify"]?.url?.trim()
              if (!url || !URL.canParse(url) || !["http:", "https:"].includes(new URL(url).protocol)) return
              const sessionID = Schema.decodeUnknownOption(SessionID)(notification.sessionID)
              const title = Option.isSome(sessionID)
                ? yield* ctx.session.get({ sessionID: sessionID.value }).pipe(
                    Effect.map((session) => session.title?.trim()),
                    Effect.catchCause(() => Effect.succeed(undefined)),
                  )
                : undefined
              yield* HttpClient.withScope(HttpClient.filterStatusOk(http))
                .execute(
                  HttpClientRequest.post(url).pipe(
                    HttpClientRequest.bodyJsonUnsafe({
                      msg_type: "text",
                      content: {
                        text: `BlackBean：${notification.text}\n会话：${title || notification.sessionID}${title ? `\n会话 ID：${notification.sessionID}` : ""}`,
                      },
                    }),
                  ),
                )
                .pipe(Effect.scoped, Effect.timeout("10 seconds"), Effect.asVoid)
            }).pipe(
              Effect.catchCause(() => Effect.logWarning("Failed to send notification")),
              Effect.forkIn(scope),
            )
          }),
        ),
        Effect.forkScoped({ startImmediately: true }),
      )
  }),
})
