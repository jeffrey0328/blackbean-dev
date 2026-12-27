import type { ExperimentalModelRelayInput, ModelRelays, ModelRelayServer } from "@opencode/client/promise"
import { Button } from "@opencode/ui/button"
import { Field } from "@opencode/ui/field"
import { Loader } from "@opencode/ui/loader"
import { Select } from "@opencode/ui/select"
import { TextInput } from "@opencode/ui/text-input"
import { createMemo, createSignal, For, type JSX, onCleanup, onMount, Show } from "solid-js"
import { useLanguage } from "@/runtime/i18n/language"
import { useLocalTask } from "@/new-session/local-task"
import { useServerSDK } from "@/runtime/server/client"
import { ServerConnection } from "@/runtime/server/registry"
import { useSettingsSurface } from "@/settings/surface"
import { SettingsRow } from "@/settings/row"
import { SettingsList } from "@/settings/list"
import { type State, transition, view } from "./relay-machine"

function createRelays(onAdded?: (relay: ModelRelayServer) => void) {
  const sdk = useServerSDK()
  const [state, setState] = createSignal<State>({ type: "empty" })
  const display = createMemo(() => view(state()))
  const controller = new AbortController()
  const dispatch = (event: Parameters<typeof transition>[1]) => setState((current) => transition(current, event))

  const run = (request: ExperimentalModelRelayInput) => {
    const attempt = Symbol()
    const next = dispatch({ type: "start", request, attempt })

    if (next.type !== "pending" || next.attempt !== attempt) return
    void sdk.api.experimental.model
      .relay(request, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(22_000)]),
      })
      .then(
        (data) => {
          const result = dispatch({ type: "done", attempt, data })

          if (result.type !== "ready" || request.action !== "save" || request.serverID) return
          const server = data.servers.find((item) => item.name === request.relay?.name)

          if (server) onAdded?.(server)
        },
        () => dispatch({ type: "failed", attempt }),
      )
  }

  onMount(() => run({ action: "read" }))
  onCleanup(() => {
    dispatch({ type: "dispose" })
    controller.abort()
  })

  return { display, dispatch, run }
}

function Feedback(props: { model: ReturnType<typeof createRelays> }) {
  const language = useLanguage()
  const state = props.model.display

  return (
    <div role="status" class="text-13-regular">
      <Show when={state().busy}>
        <Loader class="size-4" />
      </Show>
      <Show when={state().verified}>
        {language.t(state().draft?.id ? "settings.relay.verified" : "settings.relay.loggedIn")}
      </Show>
      <Show when={state().duplicate}>{language.t("settings.relay.duplicate")}</Show>
      <Show when={state().error}>
        <Show
          when={state().error === "read" || state().error === "remove"}
          fallback={language.t("settings.relay.error")}
        >
          {language.t(state().error === "read" ? "settings.relay.readError" : "settings.relay.removeError")}
          <Button variant="ghost-muted" onClick={() => props.model.run({ action: "read" })}>
            {language.t("common.retry")}
          </Button>
        </Show>
      </Show>
    </div>
  )
}

export function ProviderRelay(props: { providerID: string; directory?: string }) {
  const sdk = useServerSDK()

  return (
    <Show when={ServerConnection.builtin(sdk.server) && props.providerID} keyed>
      {(id) => <Binding providerID={id} directory={props.directory} />}
    </Show>
  )
}

function Binding(props: { providerID: string; directory?: string }) {
  const model = createRelays()
  const state = model.display
  const surface = useSettingsSurface()
  const language = useLanguage()
  const binding = () => state().data?.bindings.find((item) => item.providerID === props.providerID)
  const servers = () => state().data?.servers ?? []
  const off = createMemo(() => ({ id: "off", name: language.t("settings.relay.off") }))

  const options = createMemo(() => [
    off(),
    ...(servers().length ? servers() : [{ id: "add", name: language.t("settings.relay.add") }]),
  ])

  const selected = () => {
    const current = binding()

    if (!current?.enabled) return off()

    return servers().find((item) => item.id === current.serverID)
  }

  const bind = (item: Pick<ModelRelayServer, "id" | "name"> | null) => {
    if (!item || state().busy) return

    if (item.id === "add") return surface.select("relays")

    const enabled = item.id !== off().id
    const serverID = enabled ? item.id : binding()?.serverID

    if (!serverID) return

    model.run({
      action: "bind",
      location: props.directory ? { directory: props.directory } : undefined,
      binding: { providerID: props.providerID, serverID, enabled },
    })
  }

  return (
    <section class="settings-section settings-provider-relay" data-focus-scope>
      <SettingsList>
        <SettingsRow title={language.t("settings.relay.title")} description="">
          <Show when={state().busy}>
            <Loader class="size-4" />
          </Show>
          <Show when={state().data}>
            <Select
              aria-label={language.t("settings.relay.title")}
              options={options()}
              current={selected()}
              value={(item) => item.id}
              label={(item) => item.name}
              disabled={state().busy}
              onSelect={bind}
              placement="bottom-end"
            />
          </Show>
        </SettingsRow>
      </SettingsList>
      <Show when={state().error}>
        <Feedback model={model} />
      </Show>
    </section>
  )
}

export function SettingsRelays(props: { headerAction: JSX.Element }) {
  const sdk = useServerSDK()
  const language = useLanguage()

  return (
    <>
      <div class="settings-tab-header">
        <div class="settings-tab-header-row">
          <h2 class="settings-tab-title">{language.t("settings.relay.title")}</h2>
          <div class="settings-tab-header-actions">{props.headerAction}</div>
        </div>
      </div>
      <div class="settings-tab-body">
        <Show when={ServerConnection.builtin(sdk.server)} fallback={language.t("settings.relay.local")}>
          <RelayList />
        </Show>
      </div>
    </>
  )
}

function RelayList() {
  const language = useLanguage()
  const start = useLocalTask()

  const model = createRelays((server) => {
    const target = JSON.stringify({ host: server.host, user: server.user, port: server.port })
    start({
      title: language.t("settings.relay.setupTitle", { name: server.name }),
      text: language.t("settings.relay.setupTask", { target, port: String(server.proxyPort) }),
      skill: "ssh-setup",
    })
  })

  const state = model.display

  const users = (data: ModelRelays, id: string) =>
    data.bindings.filter((item) => item.serverID === id && item.enabled).map((item) => item.providerID)

  const field = (key: "name" | "host" | "proxyPort" | "user" | "port") => (
    <Field>
      <Field.Label>{language.t(`settings.relay.${key}`)}</Field.Label>
      <TextInput
        class="!w-full"
        appearance="large"
        dir={key === "name" ? "auto" : "ltr"}
        autocomplete="off"
        maxLength={key === "host" ? 253 : 64}
        disabled={state().busy}
        placeholder={key === "host" ? language.t("settings.relay.placeholder") : undefined}
        value={state().draft?.[key] ?? ""}
        onInput={(event) => model.dispatch({ type: "change", field: key, value: event.currentTarget.value })}
      />
    </Field>
  )

  const submit = (action: "save" | "verify") => model.run({ action, serverID: state().draft?.id, relay: state().relay })

  return (
    <section class="settings-section" data-focus-scope>
      <Show when={state().data}>
        {(data) => (
          <Show
            when={state().draft}
            fallback={
              <>
                <div class="settings-section-header">
                  <h3 class="settings-section-title">{language.t("settings.relay.servers")}</h3>
                  <Button variant="neutral" disabled={state().busy} onClick={() => model.dispatch({ type: "edit" })}>
                    {language.t("settings.relay.add")}
                  </Button>
                </div>
                <p class="text-13-regular text-v2-text-text-muted">{language.t("settings.relay.intro")}</p>
                <SettingsList>
                  <For each={data().servers}>
                    {(server) => (
                      <SettingsRow
                        title={<bdi>{server.name}</bdi>}
                        description={
                          <>
                            <bdi dir="ltr">
                              {server.host}:{server.proxyPort}
                            </bdi>{" "}
                            · {users(data(), server.id).join(", ") || language.t("settings.relay.unused")}
                          </>
                        }
                      >
                        <Button
                          variant="ghost-muted"
                          disabled={state().busy}
                          onClick={() => model.dispatch({ type: "edit", server })}
                        >
                          {language.t("common.edit")}
                        </Button>
                        <Button
                          variant="ghost-muted"
                          disabled={state().busy || users(data(), server.id).length > 0}
                          onClick={() => model.run({ action: "remove", serverID: server.id })}
                        >
                          {language.t("common.delete")}
                        </Button>
                      </SettingsRow>
                    )}
                  </For>
                </SettingsList>
              </>
            }
          >
            <h3 class="settings-section-title">
              {language.t(state().draft?.id ? "settings.relay.edit" : "settings.relay.add")}
            </h3>
            {field("name")}
            <div class="grid grid-cols-[2fr_1fr] gap-3">
              {field("host")}
              {field("proxyPort")}
            </div>
            <p class="text-13-regular text-v2-text-text-muted">{language.t("settings.relay.hint")}</p>
            <details open={!!state().draft?.user || !!state().draft?.port}>
              <summary class="cursor-pointer text-13-regular text-v2-text-text-muted">
                {language.t("settings.relay.login")}
              </summary>
              <div class="grid grid-cols-[2fr_1fr] gap-3 pt-3">
                {field("user")}
                {field("port")}
              </div>
            </details>
            <div class="flex flex-wrap items-center justify-end gap-2">
              <Button variant="neutral" disabled={state().busy} onClick={() => model.dispatch({ type: "cancel" })}>
                {language.t("common.cancel")}
              </Button>
              <Button variant="neutral" disabled={state().busy || !state().relay} onClick={() => submit("verify")}>
                {language.t("settings.relay.verify")}
              </Button>
              <Button disabled={!state().verified} onClick={() => submit("save")}>
                {language.t(state().draft?.id ? "common.save" : "settings.relay.saveSetup")}
              </Button>
            </div>
          </Show>
        )}
      </Show>
      <Feedback model={model} />
    </section>
  )
}
