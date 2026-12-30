/// <reference path="../markdown.d.ts" />

export * as SkillPlugin from "./skill.js"

import { define, type Context } from "@opencode/plugin/effect/plugin"
import { Document } from "@opencode/schema/config"
import { Effect } from "effect"
import { AbsolutePath } from "../schema.js"
import { Skill } from "../skill.js"
import { Config } from "../config.js"
import { Environment } from "../environment/index.js"
import { Flag } from "../flag.js"
import { Global } from "@opencode/util/global"
import os from "os"
import opencodeContent from "./skill/opencode.md" with { type: "text" }
import reportContent from "./skill/report.md" with { type: "text" }
import extendContent from "./skill/extend.md" with { type: "text" }
import conversationContent from "./skill/new-conversation.md" with { type: "text" }
import setupContent from "./skill/ssh-setup.md" with { type: "text" }
import readContent from "./skill/read-conversation.md" with { type: "text" }
import guideContent from "./skill/app-guide.md" with { type: "text" }
import apiContent from "./skill/opencode-api.md" with { type: "text" }
import { files } from "./skill/opencode/api.js"

export const OpencodeContent = opencodeContent
export const ReportContent = reportContent
export const ExtendContent = extendContent

export const OpencodeDescription =
  "Use this skill for any question about BlackBean, the app built on OpenCode, including how it works, using or configuring it, migrating from V1 to V2, troubleshooting it, developing plugins or integrations, using the OpenCode SDK, clients, server, or API, and contributing to the codebase. Also use it for agents, commands, skills, tools, permissions, MCP servers, providers, models, themes, keybinds, formatters, the CLI, TUI, desktop app, and web app."
const REPORT_DESCRIPTION =
  "Use when the user wants to report an opencode issue or bug. Collect standard diagnostics, add user-specific reproduction context, and publish the issue with GitHub CLI."
const EXTEND_DESCRIPTION =
  "Use when the user wants to extend or customize BlackBean, which is built on OpenCode, without changing the app: add a slash command, agent, skill, instruction file, MCP server, custom provider, formatter, or theme, or write a plugin (a server tool or hook, a terminal UI addition, or a desktop UI side panel, command, menu item, or settings page) and load it from config. Also use when a plugin or extension fails to build, load, or show. Gives the way to choose, the smallest working form of each, and how to enable and verify it."

export const Plugin = define({
  id: "opencode.skill",
  effect: Effect.fn(function* (ctx) {
    const reportContent = yield* reportContentWithDiagnostics(ctx.app)
    const environment = yield* Environment.Service
    // The API section and its files describe `opencode://` fetch, which only a local environment has.
    const api = environment.id === Environment.localID && (yield* Flag.enabled("opencode_api"))
    const skills = yield* Skill.Service
    // Skill.Service rather than ctx.skill, whose editor can't add a skill's files.
    yield* skills.transform((editor) => {
      if (environment.local) {
        editor.add(
          Skill.Info.make({
            id: Skill.ID.make("new-conversation"),
            name: Skill.Name.make("New conversation"),
            description:
              "Create an independent BlackBean conversation when the user asks to start a new chat, optionally in another project or with a first task. 创建新对话、新开对话、另开一个对话、无项目对话。",
            path: AbsolutePath.make("skill://new-conversation/SKILL.md"),
            content: conversationContent,
          }),
        )
        editor.add(
          Skill.Info.make({
            id: Skill.ID.make("ssh-setup"),
            name: Skill.Name.make("SSH setup"),
            description:
              "Configure and verify an SSH server from BlackBean after adding it for request forwarding or remote development. 配置转发服务器、远程开发环境。",
            path: AbsolutePath.make("skill://ssh-setup/SKILL.md"),
            content: setupContent,
          }),
        )
      }
      editor.add(
        Skill.Info.make({
          id: Skill.ID.make("app-guide"),
          name: Skill.Name.make("App guide"),
          description:
            "Answer where something is or how to do something in the BlackBean desktop or phone interface: menus, settings, shortcuts, panels, pairing. 界面操作、功能在哪、怎么设置、快捷键、怎么用这个应用。",
          path: AbsolutePath.make("skill://app-guide/SKILL.md"),
          content: guideContent,
        }),
      )
      editor.add(
        Skill.Info.make({
          id: Skill.ID.make("read-conversation"),
          name: Skill.Name.make("Read conversation"),
          description:
            "Find and read other BlackBean conversations when the user refers to earlier work, another chat or a session ID. 读取其他对话、查看之前的对话、上次聊过、历史会话。",
          path: AbsolutePath.make("skill://read-conversation/SKILL.md"),
          content: readContent,
        }),
      )
      editor.add(
        Skill.Info.make({
          id: Skill.ID.make("blackbean"),
          name: Skill.Name.make("BlackBean"),
          description: OpencodeDescription,
          path: AbsolutePath.make("skill://blackbean/SKILL.md"),
          // With opencode:// fetch, its API section points there instead of the `opencode api` command.
          content: api
            ? OpencodeContent.replace(/## \[API\][^]*?(?=## \[Client\])/, `${apiContent}\n`)
            : OpencodeContent,
        }),
        api ? files : undefined,
      )
      editor.add(
        Skill.Info.make({
          id: Skill.ID.make("report"),
          name: Skill.Name.make("Report"),
          description: REPORT_DESCRIPTION,
          path: AbsolutePath.make("skill://report/SKILL.md"),
          content: reportContent,
        }),
      )
      editor.add(
        Skill.Info.make({
          id: Skill.ID.make("extend"),
          name: Skill.Name.make("Extend BlackBean"),
          description: EXTEND_DESCRIPTION,
          path: AbsolutePath.make("skill://extend/SKILL.md"),
          content: ExtendContent,
        }),
      )
    })
  }),
})

const reportContentWithDiagnostics = Effect.fn("SkillPlugin.reportContentWithDiagnostics")(function* (
  app: Context["app"],
) {
  const plugins = yield* configuredPlugins()
  // Under emulation on Windows ARM64, os.arch() reads x64 but PROCESSOR_IDENTIFIER still names the ARM host.
  const emulated =
    process.platform === "win32" && os.arch() === "x64" && process.env.PROCESSOR_IDENTIFIER?.startsWith("ARM")
  return [
    ReportContent,
    "",
    "## Runtime Diagnostics Snapshot",
    "",
    "These values were captured when the built-in report skill was registered. Verify them before publishing.",
    "",
    `- opencode version: ${app.version}`,
    `- install/channel: ${app.channel}`,
    `- OS: ${os.type()} ${os.release()} (${os.platform()} ${os.arch()}${emulated ? ", emulated on ARM64" : ""})`,
    `- Terminal: ${terminal()}`,
    `- Shell: ${shell()}`,
    `- Active plugins: ${plugins.length === 0 ? "None found in config" : plugins.join(", ")}`,
    `- Log directory: ${Global.Path.log}`,
  ].join("\n")
})

const configuredPlugins = Effect.fn("SkillPlugin.configuredPlugins")(function* () {
  const config = yield* Config.Service
  return (yield* config.entries())
    .filter((entry): entry is Document => entry.type === "document")
    .flatMap((entry) => entry.info.plugins ?? [])
    .map((entry) => (typeof entry === "string" ? entry : entry.package))
    .toSorted()
})

function terminal() {
  return (
    [
      process.env.TERM_PROGRAM ? `TERM_PROGRAM=${process.env.TERM_PROGRAM}` : undefined,
      process.env.TERM ? `TERM=${process.env.TERM}` : undefined,
      process.env.COLORTERM ? `COLORTERM=${process.env.COLORTERM}` : undefined,
    ]
      .filter((item): item is string => item !== undefined)
      .join(", ") || "Unavailable: terminal environment variables are not set"
  )
}

function shell() {
  return (
    process.env.SHELL ??
    process.env.ComSpec ??
    process.env.COMSPEC ??
    "Unavailable: shell environment variable is not set"
  )
}
