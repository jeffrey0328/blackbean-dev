export * as DangerConfirmPlugin from "./danger-confirm.js"

import { ToolFailure } from "@opencode/ai/effect"
import { define } from "@opencode/plugin/effect/plugin"
import { isRecord } from "@opencode/util/record"
import { Effect } from "effect"
import { Form } from "../form.js"
import { ShellScan } from "../shell/scan.js"
import { ShellSelect } from "../shell/select.js"

const destructive = new Set([
  "rm", "rmdir", "unlink", "shred", "del", "erase", "rd", "remove-item", "ri",
  "clear-item", "format", "format-volume", "format-disk",
])
export function dangerous(command: string, shell: string, depth = 0): boolean {
  const name = ShellSelect.name(shell)
  const scan = ShellSelect.ps(shell)
    ? ShellScan.scanPowerShell(command)
    : ShellScan.scan(command, name === "zsh" ? "zsh" : name === "bash" ? "bash" : "posix")
  // Opaque syntax is not itself destructive. Recognize literal command heads inside substitutions and compounds.
  if (scan.kind === "opaque")
    return /(?:^|[;&|(\n])\s*(?:rm|rmdir|unlink|shred|del|erase|rd|remove-item|ri|clear-item|format-volume|format-disk)\b/i.test(command)
  return scan.commands.some((item) => {
    const words = item.words
    let index = 0
    while (["sudo", "command", "builtin", "env"].includes(words[index]?.toLowerCase() ?? "")) index++
    const executable = words[index]?.split(/[\\/]/).pop()?.replace(/\.exe$/i, "").toLowerCase()
    if (!executable) return false
    if (destructive.has(executable)) return true
    const args = words.slice(index + 1)
    if (executable === "git") {
      const lower = args.map((arg) => arg.toLowerCase())
      if (lower.includes("reset") && lower.includes("--hard")) return true
      if (lower.includes("clean") && !lower.some((arg) => arg === "--dry-run" || /^-[^-]*n/.test(arg)))
        return true
      return lower.includes("push") && lower.some((arg) => /^--force(?:-with-lease|-if-includes)?(?:=|$)/.test(arg) || /^-[^-]*f/.test(arg) || /^\+[^+]/.test(arg) || arg === "--delete" || arg === "-d")
    }
    if (depth >= 4) return false
    if (["bash", "sh", "zsh", "cmd", "powershell", "pwsh"].includes(executable)) {
      const flag = args.findIndex((arg) =>
        executable === "cmd" ? /^\/c$/i.test(arg) : ["powershell", "pwsh"].includes(executable) ? /^-(?:c|command)$/i.test(arg) : /^-[^-]*c/.test(arg),
      )
      if (flag >= 0 && args[flag + 1] !== undefined)
        return dangerous(args.slice(flag + 1).join(" "), executable === "cmd" ? "powershell" : executable, depth + 1)
    }
    return false
  })
}

export const Plugin = define({
  id: "blackbean.danger-confirm",
  effect: Effect.fn(function* (ctx) {
    const forms = yield* Form.Service
    const shells = yield* ShellSelect.Service
    yield* ctx.tool.hook("execute.before", (event) =>
      Effect.gen(function* () {
        if (event.tool !== "shell" || !isRecord(event.input) || typeof event.input.command !== "string") return
        if (!dangerous(event.input.command, yield* shells.resolve({ priority: "compat" }))) return
        const state = yield* forms.ask({
          sessionID: event.sessionID,
          title: "确认危险命令",
          metadata: { kind: "question", tool: { messageID: event.messageID, id: event.id } },
          fields: [{
            key: "q0",
            title: "危险命令",
            description: `此命令可能删除文件、强推或执行无法检查的操作。是否执行？\n\n${event.input.command}`,
            type: "string",
            options: [
              { value: "确认执行", label: "确认执行" },
              { value: "拒绝", label: "拒绝" },
            ],
            custom: false,
          }],
        }).pipe(Effect.orDie)
        if (state.status !== "answered" || state.ignored?.includes("q0") || state.answer.q0 !== "确认执行")
          return yield* new ToolFailure({ message: "危险命令未获明确确认，未执行。" })
      }),
    )
  }),
})
