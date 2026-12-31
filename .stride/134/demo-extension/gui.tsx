// The sample extension the site's demos install while the app is running: a side panel of work orders, the same
// orders in the composer's @ list, and a card of its own attached above the prompt.
import { For } from "solid-js"
import { Command, Mention, MenuItem, Panel, Plugin, Style, type PanelTab } from "@opencode/plugin/gui"

const orders = [
  { id: "12", title: "首页按钮在手机上点不动", owner: "小林", state: "待处理" },
  { id: "15", title: "下载页图片加载太慢", owner: "小周", state: "处理中" },
  { id: "18", title: "更新日志缺少上一版说明", owner: "小林", state: "待处理" },
]

const css = `
.orders-panel { padding: 16px; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; }
.orders-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 10px; background: var(--v2-background-bg-deep); }
.orders-row div { min-width: 0; flex: 1; }
.orders-row b { display: block; font-weight: 500; }
.orders-row small { opacity: .6; }
.orders-row button { padding: 6px 12px; border-radius: 8px; background: var(--v2-background-bg-base); font-weight: 500; cursor: pointer; }
`

export default Plugin.define({
  i18n: { en: { title: "Work orders" }, zh: { title: "工单" } },
  setup(ctx) {
    ctx.add(Style, css)
    const tab: PanelTab = {
      id: "main",
      get title() {
        return ctx.t("title")
      },
      closable: "compact",
    }
    ctx.add(Panel, {
      id: "main",
      region: "side",
      list: (input) => (input.open.includes("main") ? [tab] : []),
      render: () => (
        <div class="orders-panel">
          <For each={orders}>
            {(order) => (
              <div class="orders-row">
                <div>
                  <b>
                    #{order.id} {order.title}
                  </b>
                  <small>
                    {order.owner} · {order.state}
                  </small>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    ctx.screen.current()?.composer.attach({
                      type: "note",
                      origin: ctx.id,
                      commentID: `order-${order.id}`,
                      label: `工单 #${order.id}`,
                      title: order.title,
                      subtitle: `工单 #${order.id} · ${order.owner} · ${order.state}`,
                      icon: "checklist",
                      subject: `work order ${order.id}: ${order.title}`,
                      comment: "",
                    })
                  }
                >
                  带进对话
                </button>
              </div>
            )}
          </For>
        </div>
      ),
    })
    const open = () => {
      const session = ctx.sessions.current()
      if (session) ctx.layout.open(`${ctx.id}:main`, session)
    }
    ctx.add(Command, () => ({ id: "open", title: ctx.t("title"), run: open }))
    ctx.add(MenuItem, (): MenuItem => ({ menu: "session.panel", id: "open", title: ctx.t("title"), icon: "checklist", run: open }))
    ctx.add(Mention, {
      id: "orders",
      tag: "工单",
      icon: "checklist",
      search: (input) =>
        orders
          .filter((order) => `工单${order.id} ${order.title}`.includes(input.query))
          .map((order) => ({
            id: order.id,
            label: `工单${order.id}`,
            description: order.title,
            context: `Work order ${order.id}: ${order.title}. Owner ${order.owner}, ${order.state}.`,
          })),
    })
  },
})
