import { Mention, Plugin } from "@opencode/plugin/gui"

const tickets = [
  { id: "T-101", title: "登录页白屏", body: "工单 T-101：Windows 上登录成功后页面一片空白，刷新两次才恢复。" },
  { id: "T-102", title: "导出表格丢行", body: "工单 T-102：导出 CSV 时超过 500 行的部分没有写进文件。" },
]

const notes = [{ id: "release", label: "发版须知", context: "发版须知：发版前必须先更新版本号并写好更新说明。" }]

export default Plugin.define({
  setup(ctx) {
    // Tagged: its rows list under a "工单" heading, shared with any other plugin that uses the same tag.
    ctx.add(Mention, {
      id: "tickets",
      tag: "工单",
      icon: "cube",
      search: (input) =>
        tickets
          .filter((ticket) => ticket.title.toLowerCase().includes(input.query.toLowerCase()))
          .map((ticket) => ({ id: ticket.id, label: ticket.title, description: ticket.id, context: ticket.body })),
    })

    // Untagged: its rows list under the localized "Custom" heading.
    ctx.add(Mention, {
      id: "notes",
      search: (input) =>
        notes.filter((note) => note.label.toLowerCase().includes(input.query.toLowerCase())),
    })
  },
})
