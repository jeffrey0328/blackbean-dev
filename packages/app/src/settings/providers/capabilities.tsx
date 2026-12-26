import { Button } from "@opencode/ui/button"
import { Switch } from "@opencode/ui/switch"
import { TextInput } from "@opencode/ui/text-input"
import { Tabs } from "@opencode/ui/tabs"
import { For, Show, createEffect, createMemo, createSignal, onCleanup, untrack } from "solid-js"
import { pluginLabel } from "@/providers/catalog/plugin"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform } from "@/runtime/platform/platform"
import { createDesktopPluginRows, PluginUpdateButton } from "@/runtime/plugin/extension-plugins"
import { useServerSDK } from "@/runtime/server/client"
import { ServerConnection } from "@/runtime/server/registry"
import { ExtensionLoadFailed } from "@/settings/extension-load"
import { SettingsList } from "@/settings/list"
import { capabilityView, createCapabilityState, transitionCapability, type CapabilityEvent } from "./capability-machine"
import { confirmID, extensionCatalog, groups, notifyID, type ExtensionSettings } from "./extension-catalog"
import type { PluginInventory } from "./plugin-inventory"

const errorKeys = {
  invalid: "settings.providers.custom.error.urlInvalid",
  timeout: "home.sessions.load.timeout",
  request: "common.requestFailed",
} as const

const names = {
  "opencode.agent": "settings.capabilities.name.agent",
  "opencode.config.agent": "settings.capabilities.name.agentConfig",
  "opencode.goal": "settings.capabilities.name.goal",
  "opencode.plan": "settings.capabilities.name.plan",
  "opencode.home-memory": "settings.capabilities.name.memory",
  "opencode.tool.input.repair": "settings.capabilities.name.toolRepair",
  "opencode.prompt.identity": "settings.capabilities.name.identity",
  "opencode.prompt.verbosity": "settings.capabilities.name.verbosity",
  "opencode.config.instruction": "settings.capabilities.name.instructions",
  "opencode.config.compaction": "settings.capabilities.name.compaction",
  "opencode.config.reference": "settings.capabilities.name.references",
  "opencode.config.session-search": "settings.capabilities.name.sessionSearchConfig",
  "opencode.config.mcp": "settings.capabilities.name.mcpConfig",
  "opencode.config.skill": "settings.capabilities.name.skillConfig",
  "opencode.config.provider": "settings.capabilities.name.providerConfig",
  "opencode.config.command": "settings.capabilities.name.commandConfig",
  "opencode.config.formatter": "settings.capabilities.name.formatter",
  "opencode.config.tool-output": "settings.capabilities.name.toolOutput",
  "opencode.fork-notice": "settings.capabilities.name.forkNotice",
  "opencode.warming": "settings.capabilities.name.warming",
  "opencode.models.dev": "settings.capabilities.name.modelCatalog",
  "opencode.tool.write": "settings.capabilities.name.write",
  "opencode.tool.patch": "settings.capabilities.name.patch",
  "opencode.tool.question": "settings.capabilities.name.question",
  "opencode.tool.subagent": "settings.capabilities.name.subagent",
  "opencode.tool.automation": "settings.capabilities.name.automation",
  "opencode.tool.session-search": "settings.capabilities.name.sessionSearch",
  "opencode.tool.session-interrupt": "settings.capabilities.name.interrupt",
  "opencode.tool.session-watch": "settings.capabilities.name.watch",
  "opencode.tool.image-generate": "settings.capabilities.name.image",
  "opencode.tool.video-generate": "settings.capabilities.name.video",
  "opencode.tool.read": "settings.permissions.tool.read.title",
  "opencode.tool.edit": "settings.permissions.tool.edit.title",
  "opencode.tool.glob": "settings.permissions.tool.glob.title",
  "opencode.tool.grep": "settings.permissions.tool.grep.title",
  "opencode.tool.shell": "settings.permissions.tool.shell.title",
  "opencode.tool.skill": "settings.permissions.tool.skill.title",
  "opencode.tool.todo": "settings.permissions.tool.todowrite.title",
  "opencode.tool.webfetch": "settings.permissions.tool.webfetch.title",
  "opencode.tool.websearch": "settings.permissions.tool.websearch.title",
} as const

export function ExtensionCapabilities(props: { inventory: PluginInventory }) {
  const language = useLanguage()
  const config = props.inventory.config

  const settings = createMemo(() => {
    const current = config.view()

    return current.status === "ready" ? current.value : undefined
  })

  return (
    <Show
      when={settings()}
      fallback={
        <Show when={config.view().status === "error"} fallback={<p>{language.t("common.loading")}</p>}>
          <ExtensionLoadFailed
            message={language.t("settings.extensions.sources.loadFailed")}
            retry={language.t("common.retry")}
            onRetry={config.retry}
          />
        </Show>
      }
    >
      {(values) => (
        <Show when={props.inventory.key()} keyed>
          <CapabilityList inventory={props.inventory} settings={values()} />
        </Show>
      )}
    </Show>
  )
}

function CapabilityList(props: { inventory: PluginInventory; settings: ExtensionSettings }) {
  const language = useLanguage()
  const sdk = useServerSDK()
  const inventory = props.inventory
  const updates = inventory.updates
  const [state, setState] = createSignal(createCapabilityState(props.settings))
  const view = createMemo(() => capabilityView(state()))
  const controller = new AbortController()

  const dispatch = (event: CapabilityEvent) => {
    const previous = untrack(state)
    const result = transitionCapability(previous, event)

    if (result.state !== previous) setState(result.state)
    const effect = result.effect

    if (!effect) return

    if (effect.type === "refresh") {
      inventory.config.invalidate()
      inventory.plugins.invalidate()

      return
    }

    const attempt = effect.attempt
    const timeout = AbortSignal.timeout(15_000)
    const signal = AbortSignal.any([controller.signal, timeout])
    void sdk.api.experimental.config
      .update({ experimental: { extensions: { [effect.id]: effect.change } } }, { signal })
      .then(
        () => dispatch({ type: "saved", attempt }),
        () => dispatch({ type: timeout.aborted ? "timeout" : "failed", attempt }),
      )
  }

  createEffect(() => dispatch({ type: "synced", settings: props.settings }))
  onCleanup(() => {
    dispatch({ type: "disposed" })
    controller.abort()
  })

  const desktop =
    usePlatform().plugins && ServerConnection.builtin(sdk.server)
      ? createDesktopPluginRows({
          get plugins() {
            return inventory.list()
          },
          updates,
        })
      : undefined

  const settings = createMemo(() => view().settings)

  const catalog = createMemo(() =>
    extensionCatalog(inventory.list(), settings(), [
      ...(desktop?.unnamed() ?? []),
      ...(desktop?.failedBuiltins() ?? []),
      ...inventory.list().flatMap((plugin) => (plugin.id && desktop?.kind(plugin.id) ? [plugin.id] : [])),
    ]),
  )

  const name = (id: string) => {
    if (id === confirmID) return language.t("settings.capabilities.dangerConfirm")

    if (id === notifyID) return language.t("settings.capabilities.notify")

    if (Object.hasOwn(names, id)) {
      // SAFETY: The own-property check restricts the lookup to the keys in this fixed table.
      return language.t(names[id as keyof typeof names])
    }

    if (/^opencode\.prompt\.(openai|anthropic|arcee|meta)$/.test(id))
      return language.t("settings.capabilities.name.modelPrompt", { name: id.slice("opencode.prompt.".length) })

    if (!id.startsWith("opencode.")) return id.replace(/[._-]+/g, " ")

    return id.replace(/^opencode\.(?:tools?\.|provider\.|websearch\.|vcs\.)?/, "").replace(/[._-]+/g, " ")
  }

  const toggle = (id: string, split: boolean) => (
    <div class="flex shrink-0 items-center gap-2">
      <Show when={view().saving === id && !view().savingUrl}>
        <span role="status" class="text-11-regular text-v2-text-text-muted">
          {language.t("common.saving")}
        </span>
      </Show>
      <Switch
        hideLabel={!split}
        disabled={view().busy}
        checked={view().enabled(id)}
        onChange={(enabled) => dispatch({ type: "toggle", id, enabled })}
      >
        <Show when={split} fallback={name(id)}>
          {language.t("settings.plugins.part.server")}
          <span class="sr-only">{name(id)}</span>
        </Show>
      </Switch>
    </div>
  )

  const notification = () => (
    <form
      class="flex min-w-0 items-center gap-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()

        if (!view().unchanged) dispatch({ type: "save" })
      }}
    >
      <TextInput
        class="min-w-0 flex-1"
        type="url"
        dir="ltr"
        autocomplete="off"
        aria-label={language.t("settings.capabilities.notifyUrl")}
        aria-invalid={view().error(notifyID) === "invalid"}
        placeholder={language.t("settings.capabilities.notifyUrl")}
        value={view().url}
        disabled={view().busy}
        onInput={(event) => dispatch({ type: "edited", url: event.currentTarget.value })}
      />
      <Button size="small" variant="neutral" type="submit" disabled={view().busy || view().unchanged}>
        {language.t(view().savingUrl ? "common.saving" : "common.save")}
      </Button>
    </form>
  )

  const row = (id: string) => {
    const plugin = () => catalog().registry.get(id)
    const failed = () => desktop?.failedBuiltins().includes(id)
    const managed = () => (desktop && (desktop.kind(id) || failed()) ? desktop : undefined)

    return (
      <>
        <Show
          when={managed()}
          fallback={
            <div class="settings-extension-row">
              <div class="settings-extension-lead">
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                  <span class="settings-extension-name truncate" title={id}>
                    {name(id)}
                  </span>
                  <Show when={id === confirmID || id === notifyID}>
                    <span class="text-11-regular text-v2-text-text-muted">
                      {language.t(
                        id === notifyID
                          ? "settings.capabilities.notifyDescription"
                          : "settings.capabilities.dangerConfirmDescription",
                      )}
                    </span>
                  </Show>
                  <Show when={id === notifyID}>{notification()}</Show>
                  <Show when={plugin()?.state.status === "failed"}>
                    <span class="settings-server-dialog-error">{language.t("settings.plugins.status.failed")}</span>
                  </Show>
                </div>
              </div>
              <Show when={plugin()}>{(item) => <PluginUpdateButton plugin={item()} updates={updates} />}</Show>
              {toggle(id, false)}
            </div>
          }
        >
          {(host) =>
            host().row({
              id,
              name: name(id),
              builtin: failed(),
              get plugin() {
                return plugin()
              },
              toggle: !failed() && (plugin()?.features.server || view().settings[id]) ? toggle(id, true) : undefined,
            })
          }
        </Show>
        <Show when={view().error(id)}>
          {(error) => (
            <p role="alert" class="settings-server-dialog-error">
              {language.t(errorKeys[error()])}
            </p>
          )}
        </Show>
      </>
    )
  }

  const grouped = () => (
    <For each={groups}>
      {(category) => {
        const ids = createMemo(() => catalog().rows.get(category) ?? [])
        const populated = createMemo(() => ids().length > 0 || (category === "tools" && catalog().updates.length > 0))

        return (
            <details open={category === "security" || category === "scheduling" || !populated()}>
              <summary class="settings-section-title">{language.t(`settings.capabilities.group.${category}`)}</summary>
              <Show
                when={populated()}
                fallback={<p class="settings-interface-intro">{language.t("settings.capabilities.empty")}</p>}
              >
                <SettingsList variant="catalog">
                  <For each={ids()}>{row}</For>
                  <Show when={category === "tools"}>
                    <For each={catalog().updates}>
                      {(plugin) => (
                        <div class="settings-extension-row">
                          <span class="settings-extension-name truncate">{pluginLabel(plugin)}</span>
                          <PluginUpdateButton plugin={plugin} updates={updates} />
                        </div>
                      )}
                    </For>
                  </Show>
                </SettingsList>
              </Show>
            </details>
        )
      }}
    </For>
  )

  return (
    <div class="settings-capabilities">
      <Show when={inventory.list().some((plugin) => !plugin.experimental?.bundle && plugin.source.type === "package")}>
        <div class="flex justify-end">
          <Button
            size="small"
            variant="ghost-muted"
            disabled={updates.checking()}
            aria-busy={updates.checking()}
            onClick={updates.check}
          >
            {language.t(updates.checking() ? "settings.plugins.checking" : "settings.plugins.check")}
          </Button>
        </div>
      </Show>
      <Tabs variant="pill" defaultValue="interface" class="settings-subtabs">
        <Tabs.List>
          <Tabs.Trigger value="interface">{language.t("settings.desktop.interfacePages")}</Tabs.Trigger>
          <Tabs.Trigger value="kernel">{language.t("settings.capabilities.kernel")}</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="interface">
          <Show
            when={catalog().rows.get("interface")?.length}
            fallback={<p class="settings-interface-intro">{language.t("desktop.extensions.empty")}</p>}
          >
            <SettingsList variant="catalog">
              <For each={catalog().rows.get("interface")}>{row}</For>
            </SettingsList>
          </Show>
        </Tabs.Content>
        <Tabs.Content value="kernel">
          {grouped()}
        </Tabs.Content>
      </Tabs>
    </div>
  )
}
