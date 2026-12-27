import type { BuiltinLayout } from "@opencode/plugin/gui/builtin"
import { useLanguage } from "@/runtime/i18n/language"
import { ServerConnection } from "@/runtime/server/registry"
import { useGlobal } from "@/runtime/server/runtime"
import { useSettingsSurface } from "@/settings/surface"
import { openNotificationSession } from "@/shell/notifications/notification"
import { showToast } from "@/shell/notifications/toast"
import { useTabs } from "@/shell/tabs/tabs"

export function useLocalTask(): BuiltinLayout["startLocalTask"] {
  const global = useGlobal()
  const tabs = useTabs()
  const surface = useSettingsSurface()
  const language = useLanguage()

  const start = async (input: Parameters<BuiltinLayout["startLocalTask"]>[0]) => {
    const server = global.servers.list().find(ServerConnection.builtin)
    const key = server && ServerConnection.key(server)
    const api = key && global.serverCtx(key)?.sdk.api

    if (!key || !api) throw new Error()

    const options = { signal: AbortSignal.timeout(30_000) }
    const folder = await api.experimental.project.createUnassigned(options)
    const session = await api.session.create({ location: { directory: folder.directory }, title: input.title }, options)

    if (surface.overlay()) surface.close()
    openNotificationSession(tabs, key, session.id)
    await api.session
      .prompt({ sessionID: session.id, text: input.text, skills: [{ id: input.skill }] }, options)
      .catch(() => showToast({ variant: "error", title: language.t("session.localTask.sendError") }))
  }

  return (input) => {
    void start(input).catch(() => showToast({ variant: "error", title: language.t("session.localTask.createError") }))
  }
}
