export * as ClaudeIntegration from "./integration.js"

import type { Context } from "@opencode/plugin/effect/plugin"
import { Effect, Stream, SubscriptionRef } from "effect"
import { Credential } from "../../../credential.js"
import type { IntegrationConnection } from "../../../integration/connection.js"
import { ModelDiscovery } from "../../../model-discovery.js"
import { ProviderRefresh } from "../refresh.js"
import { ClaudeProbe } from "./claude/probe.js"
import type { ClaudeQueryOptions } from "./claude/query-options.js"
import type { ClaudeStatus } from "./claude/status.js"
import { ClaudeProvider } from "./provider.js"

export const ACCOUNT_METHOD_ID = "claude-account"
export const SETTINGS_METHOD_ID = "claude-settings"

// Connections saved as `claude-login`, from before there were two methods, take whatever Claude Code finds.
export const mode = Effect.fn("ClaudeIntegration.mode")(function* (
  ctx: Context,
): Effect.fn.Return<ClaudeQueryOptions.Mode> {
  const connection = yield* ctx.integration.connection.active(ClaudeProvider.ID)
  if (!connection) return "auto"
  const credential = yield* ctx.integration.connection.resolve(connection).pipe(Effect.orDie)
  if (credential?.type !== "external") return "auto"
  if (credential.methodID === ACCOUNT_METHOD_ID) return "account"
  if (credential.methodID === SETTINGS_METHOD_ID) return "settings"
  return "auto"
})

// A method only records which connection the user chose. The login itself belongs to `claude`, and the plugin never
// sees a token (specs/v2/claude-agent-provider.md, "Login").
export const register = Effect.fn("ClaudeIntegration.register")(function* (
  ctx: Context,
  status: ClaudeStatus.Interface,
) {
  yield* ctx.integration.transform((editor) => {
    editor.update(ClaudeProvider.ID, (integration) => {
      integration.name = "Claude Agent"
    })
    editor.method.update({
      integrationID: ClaudeProvider.ID,
      method: { id: ACCOUNT_METHOD_ID, type: "external", label: "Claude account" },
    })
    editor.method.update({
      integrationID: ClaudeProvider.ID,
      method: { id: SETTINGS_METHOD_ID, type: "external", label: "Claude settings file" },
    })
  })

  yield* SubscriptionRef.changes(status.state).pipe(
    Stream.runForEach((state) =>
      Effect.gen(function* () {
        if (state.type === "checking") return
        const connection = yield* ctx.integration.connection.active(ClaudeProvider.ID)
        if (!connection) return
        yield* ctx.integration.connection.status({
          integrationID: ClaudeProvider.ID,
          connection,
          status: problem(state),
        })
      }),
    ),
    Effect.forkScoped,
  )

  // Check again when the user connects. opencode keeps a problem per connection, so a new connection starts with
  // none, and the user may have just run `claude auth login`.
  yield* ProviderRefresh.onSwitch(ClaudeProvider.ID, status.refresh())

  // Fetching models asks `claude` again: there is no models endpoint to call.
  const discovery = yield* ModelDiscovery.Service
  yield* discovery.register(
    ClaudeProvider.ID,
    Effect.gen(function* () {
      yield* status.refresh()
      const state = yield* SubscriptionRef.get(status.state)
      // Activating the current connection again makes the other project folders check too
      const connection = yield* ctx.integration.connection.active(ClaudeProvider.ID)
      if (connection?.type === "credential")
        yield* ctx.credential.activate({ credentialID: Credential.ID.make(connection.id) }).pipe(Effect.orDie)
      const issue = problem(state)
      if (issue)
        return yield* new ModelDiscovery.Error({
          reason: "failed",
          message: issue.message,
        })
      if (state.type !== "ready") return []
      return state.probe.models
        .filter((model) => model.value !== "default")
        .map((model) => ({ id: model.value, name: model.displayName }))
    }),
  )
})

function problem(state: ClaudeStatus.State): IntegrationConnection.Status | undefined {
  if (state.type === "missing")
    return {
      status: "needs_auth",
      message: "Claude Code is not installed. Install it, then run `claude auth login`.",
      url: "https://code.claude.com/docs/en/setup",
    }
  // The message already says what went wrong with Claude Code.
  if (state.type === "failed") return { status: "needs_auth", message: state.message }
  if (state.type === "ready" && !ClaudeProbe.isLoggedIn(state.probe.account))
    return { status: "needs_auth", message: ClaudeProbe.loginMessage(state.configDir) }
  return undefined
}
