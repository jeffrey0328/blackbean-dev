import type { PluginInfo } from "@opencode/client/promise"
import { createEffect, createMemo, createSignal, on, onCleanup, Show, untrack, type JSX } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useServerSDK } from "@/runtime/server/client"
import { useData } from "@/runtime/server/current"
import { formatServerError } from "@/runtime/server/errors"
import { createExtensionLoad, ExtensionLoadFailed } from "@/settings/extension-load"
import { showToast } from "@/shell/notifications/toast"
import { bundledResources, extensionSettings } from "./extension-catalog"
import {
  createPluginUpdateState,
  pluginUpdateChecking,
  pluginUpdateView,
  transitionPluginUpdate,
  type PluginUpdateEffect,
  type PluginUpdateEvent,
} from "./plugin-update-machine"

export function createPluginInventory(scope: { project?: () => string; active?: () => string | undefined }) {
  const sdk = useServerSDK()
  const data = useData()
  const key = () => `${sdk.scope}\0${scope.project?.() ?? ""}`
  const location = () => (scope.project ? { directory: scope.project() } : undefined)

  const plugins = createExtensionLoad({
    key,
    task: async (_, signal) => (await sdk.api.plugin.list({ location: location() }, { signal })).data,
  })

  const config = createExtensionLoad({
    key: () => sdk.scope,
    task: async (_, signal) => extensionSettings(await sdk.api.config.get(undefined, { signal })),
  })

  // Load shared and project lists together. A project list on its own would briefly label shared items as local.
  const skills = createExtensionLoad({
    key,
    task: () => Promise.all([data.location.skill.sync(), scope.project && data.location.skill.sync(location())]),
  })

  const mcps = createExtensionLoad({
    key: () => `${key()}\0${scope.active?.() ?? ""}`,
    task: () => {
      const directory = scope.active?.() ?? scope.project?.()

      return Promise.all([data.location.mcp.server.sync(), directory && data.location.mcp.server.sync({ directory })])
    },
  })

  onCleanup(sdk.event.on("config.updated", config.invalidate))
  onCleanup(sdk.event.on("plugin.updated", plugins.invalidate))

  const list = createMemo(() => {
    const current = plugins.view()

    return current.status === "ready" ? current.value : []
  })

  const resources = createMemo(() => bundledResources(list()))

  const inventory = { key, location, plugins, config, list, resources, skills, mcps }

  return { ...inventory, updates: createPluginUpdates(inventory) }
}

export type PluginInventory = ReturnType<typeof createPluginInventory>

/** Wait for ownership information before painting any rows, including the project/shared split. */
export function InventoryReady(props: {
  inventory: PluginInventory
  resource?: "skills" | "mcps"
  children: JSX.Element
}) {
  const language = useLanguage()
  const plugins = props.inventory.plugins
  const resource = () => (props.resource ? props.inventory[props.resource] : undefined)
  const ready = () => plugins.view().status === "ready" && (!resource() || resource()?.view().status === "ready")
  const error = () => [plugins, resource()].find((item) => item?.view().status === "error")

  return (
    <Show
      when={ready()}
      fallback={
        <Show when={error()} fallback={<p>{language.t("common.loading")}</p>}>
          {(failed) => (
            <ExtensionLoadFailed
              message={language.t(
                failed() === plugins
                  ? "settings.extensions.plugins.loadFailed"
                  : "settings.extensions.sources.loadFailed",
              )}
              retry={language.t("common.retry")}
              onRetry={() => failed().retry()}
            />
          )}
        </Show>
      }
    >
      {props.children}
    </Show>
  )
}

function createPluginUpdates(inventory: {
  key: () => string
  location: () => { directory: string } | undefined
  list: () => readonly PluginInfo[]
  plugins: { invalidate: () => void }
}) {
  const language = useLanguage()
  const sdk = useServerSDK()
  const [state, setState] = createSignal(createPluginUpdateState())
  const controller = new AbortController()
  const options = () => ({ signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60_000)]) })

  const flags = (list: readonly PluginInfo[]) =>
    Object.fromEntries(
      list.flatMap((plugin) =>
        plugin.source.type === "package" ? [[plugin.source.target, plugin.source.outdated === true]] : [],
      ),
    )

  const dispatch = (event: PluginUpdateEvent) => {
    const previous = untrack(state)
    const result = transitionPluginUpdate(previous, event)

    if (result.state !== previous) setState(() => result.state)
    result.effects.forEach(run)
  }

  const run = (effect: PluginUpdateEffect) => {
    if (effect.type === "refresh") return inventory.plugins.invalidate()

    if (effect.type === "failed")
      return showToast({ title: language.t("common.requestFailed"), description: effect.message })
    const location = inventory.location()

    if (effect.type === "check") {
      const attempt = effect.attempt

      return void sdk.api.plugin.check({ location }, options()).then(
        (result) => dispatch({ type: "check.succeeded", attempt, outdated: flags(result.data) }),
        (error) => dispatch({ type: "check.failed", attempt, message: formatServerError(error, language.t) }),
      )
    }

    const id = effect.id
    void sdk.api.plugin.update({ location, targets: [effect.target] }, options()).then(
      () => dispatch({ type: "update.succeeded", id }),
      (error) => dispatch({ type: "update.failed", id, message: formatServerError(error, language.t) }),
    )
  }

  createEffect(on(inventory.key, () => dispatch({ type: "server.changed" }), { defer: true }))
  createEffect(on(inventory.list, (list) => dispatch({ type: "list.loaded", outdated: flags(list) })))
  onCleanup(() => {
    dispatch({ type: "disposed" })
    controller.abort()
  })

  return {
    checking: () => pluginUpdateChecking(state()),
    check: () => dispatch({ type: "check.requested" }),
    view: (source: Parameters<typeof pluginUpdateView>[1]) => pluginUpdateView(state(), source),
    update: (target: string) => dispatch({ type: "update.requested", target }),
  }
}
