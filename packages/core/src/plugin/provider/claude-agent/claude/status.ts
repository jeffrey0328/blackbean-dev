export * as ClaudeStatus from "./status.js"

import { Effect, Semaphore, SubscriptionRef } from "effect"
import type { ClaudeIO } from "./io.js"
import { ClaudeProbe } from "./probe.js"
import { ClaudeQueryOptions } from "./query-options.js"

export type State =
  | { readonly type: "checking" }
  | { readonly type: "missing" }
  | { readonly type: "failed"; readonly message: string }
  | {
      readonly type: "ready"
      readonly probe: ClaudeProbe.Result
      readonly configDir?: string
      readonly fromChat?: boolean
    }

export interface Interface {
  readonly state: SubscriptionRef.SubscriptionRef<State>
  // Read for every launch, so switching the connection takes effect on the next request
  readonly mode: () => Effect.Effect<ClaudeQueryOptions.Mode>
  readonly refresh: () => Effect.Effect<void>
  // What a chat's own process found when it started
  readonly report: (next: State) => Effect.Effect<void>
}

export const make = Effect.fn("ClaudeStatus.make")(function* (
  io: ClaudeIO.Interface,
  connection: () => Effect.Effect<Record<string, string>>,
  configDirs: () => Effect.Effect<readonly string[]> = () => Effect.succeed([]),
  mode: () => Effect.Effect<ClaudeQueryOptions.Mode> = () => Effect.succeed("auto"),
) {
  const state = yield* SubscriptionRef.make<State>({ type: "checking" })
  const lock = yield* Semaphore.make(1)

  // Serialized so a reconnect checks again after startup, rather than racing it with an older account snapshot.
  const refresh = Effect.fn("ClaudeStatus.refresh")(function* () {
    const executable = io.which()
    if (!executable) return yield* SubscriptionRef.set(state, { type: "missing" })
    const current = yield* mode()
    const env = ClaudeQueryOptions.launchEnv(yield* connection(), io, current)
    // Without a relay, `claude` would fall back to the Claude login, which this connection did not choose
    if (current === "settings" && !ClaudeQueryOptions.hasRelay(env))
      return yield* SubscriptionRef.set(state, { type: "failed", message: ClaudeQueryOptions.NO_RELAY })
    const next = yield* ClaudeProbe.run(ClaudeQueryOptions.base({ executable, io, connection: env })).pipe(
      Effect.map((probe): State => ({ type: "ready", probe, configDir: env.CLAUDE_CONFIG_DIR })),
      Effect.catch((error) =>
        Effect.logWarning("Claude Code login check failed", { cause: error.cause }).pipe(
          Effect.as<State>({
            type: "failed",
            message: error.cause instanceof Error ? error.cause.message : String(error.cause),
          }),
        ),
      ),
    )
    yield* SubscriptionRef.set(state, next)
  }, lock.withPermit)

  // A model with its own configDir runs another account, which must not replace the provider's login, prices and models.
  // Every folder in the provider's list is its own, so those follow the folder a chat last started on.
  const report = Effect.fn("ClaudeStatus.report")(function* (next: State) {
    if (next.type === "ready") {
      const own = [yield* connection(), ...(yield* configDirs()).map((dir) => ({ CLAUDE_CONFIG_DIR: dir }))].map(
        (env) => ClaudeQueryOptions.withoutDefaultFolder(env, io).CLAUDE_CONFIG_DIR,
      )
      if (!own.some((dir) => dir === next.configDir)) return
    }
    yield* SubscriptionRef.set(state, next)
  })

  return { state, mode, refresh, report } satisfies Interface
})
