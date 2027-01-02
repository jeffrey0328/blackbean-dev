import { lazy, onCleanup, Suspense } from "solid-js"
import { Command, MenuItem, Page, Style, TitlebarItem, type PanelTab, type Plugin } from "@opencode/plugin/gui"
import { BuiltinPanel, BuiltinWorkspaceTool, onIdle } from "@opencode/plugin/gui/builtin"
import type definition from "./index"
import styles from "./stats.css?inline"

const setup: Plugin.Setup<typeof definition> = (ctx) => {
  const SessionStatsTab = lazy(() => import("./tab"))
  const StatsPage = lazy(() => import("./page"))

  ctx.add(Style, styles)
  onCleanup(onIdle(() => void SessionStatsTab.preload()))

  const open = () => {
    const session = ctx.sessions.current()

    if (session) ctx.layout.open(`${ctx.id}:main`, session)
  }

  const tab: PanelTab = {
    id: "main",
    get title() {
      return ctx.t("tab.title")
    },
    closable: "compact",
  }

  ctx.add(BuiltinPanel, {
    id: "main",
    region: "side",
    mobile: {
      get title() {
        return ctx.t("mobile.title")
      },
      order: 45,
      kind: "menu",
      icon: "window-analytics",
    },
    list: (input) => (input.open.includes("main") ? [tab] : []),
    render: (props) => (
      <Suspense>
        <SessionStatsTab session={props.session} />
      </Suspense>
    ),
  })

  ctx.add(BuiltinWorkspaceTool, (): BuiltinWorkspaceTool => ({
    title: ctx.t("menu.open"),
    icon: "window-analytics",
    order: 50,
    enabled: !!ctx.sessions.current(),
    open,
  }))

  ctx.add(Command, (): Command => ({ id: "open", title: ctx.t("command.open"), run: open }))

  ctx.add(MenuItem, (): MenuItem | undefined => {
    const session = ctx.sessions.current()

    if (!session) return undefined

    return {
      menu: "session.panel",
      id: "open",
      title: ctx.t("menu.open"),
      icon: "window-analytics",
      keybind: `${ctx.id}.open`,
      opened: ctx.layout.state(`${ctx.id}:main`, session) !== "closed",
      run: open,
    }
  })

  ctx.add(Page, {
    id: "stats",
    get title() {
      return ctx.t("page.title")
    },
    render: () => (
      <Suspense>
        <StatsPage />
      </Suspense>
    ),
  })

  ctx.add(
    TitlebarItem,
    (): TitlebarItem => ({ id: "stats", label: ctx.t("page.title"), icon: "window-analytics", page: "stats" }),
  )
}

export default setup
