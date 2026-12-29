# #123 Claude Agent 分成账号登录和设置文件接入两个连接项

## 目标（用户已定）

像 OpenAI 的账号登录和密钥一样，当前选中哪个连接就走哪条路。没有重新选过的旧连接保持 1.2.3 的行为。

## 做法

核心 `packages/core/src/plugin/provider/claude-agent/`：

1. `integration.ts` 注册两个 `external` 方法：`claude-account`（账号登录）、`claude-settings`（设置文件接入）。不再注册 `claude-login`；已存的 `claude-login` 连接照常可用。
2. 模式由当前连接的 `methodID` 决定（`ctx.integration.connection.resolve`）：`claude-account` → `"account"`，`claude-settings` → `"settings"`，其他（含旧的 `claude-login`、没有连接）→ `"auto"`。
3. `claude/query-options.ts` 的签名定为 `launchEnv(connection, io, mode = "auto")`，返回值里值为 `undefined` 的键表示从启动环境中删掉（要盖过 `io.env()`）。
   - `auto`：与现在完全相同。
   - `account`：系统环境和 settings env 里的 `ANTHROPIC_BASE_URL`、`ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_MODEL`、`ANTHROPIC_SMALL_FAST_MODEL`、`ANTHROPIC_DEFAULT_*`、`CLAUDE_CODE_USE_BEDROCK/VERTEX/FOUNDRY` 全部去掉；settings env 的其余项（如代理）保留。
   - `settings`：上述键只认 settings env 的值，系统环境里的去掉。
   - 三种模式下，黑豆配置（`connection`）里写的值都优先，现有的“不把 settings 密钥发到别的地址”规则保留。
4. 状态检查、对话、网页搜索、计价四处都按当前模式启动。切换连接后下一次请求必须用新模式（进程要重启，登录状态要重新检查）。
5. `settings` 模式下，settings env 与黑豆配置里都没有地址、密钥或云平台开关时：连接状态为 `needs_auth`，对话报错，说明“Claude 设置文件里没有中转地址或密钥”。不许悄悄退回账号登录。

界面 `packages/app`：

6. 添加 Claude Agent 时让用户在两项里选，选哪项就用哪个 `methodID` 连接；“添加提供商”预设面板和模型选择器里的连接弹窗都要能选。先读 `providers/connect/dialog-machine.ts`、`dialog.tsx` 的 `ClaudeAgentSetup`、`settings/providers/preset-form.tsx`。
7. “设置文件接入”这一步不显示 `claude auth login` 命令和安装按钮以外的账号说明；说明它读取 `settings.json` 里的 `env`。
8. 两项的名称与说明走 i18n，中文与英文都加（用户界面是中文，这一点覆盖“只加英文”的约定）：账号登录 / Claude account，设置文件接入 / Claude settings file。已连接的两条连接在列表里能分清。
9. 状态按 `packages/app/AGENTS.md` 的状态机规则写；更新 `lab` 里的 Claude 示例。

其他：

10. 测试：核心补三种模式与缺中转提示；界面补状态机用例。命令行与 TUI 里写死 `claude-login` 的地方和测试一并检查。
11. 文档 `specs/v2/claude-agent-provider.md`、`services/site/src/docs/content/claude-agent.mdx` 与 `zh/`。
12. 不加开关，不改用户电脑上的任何文件。不升版本号、不提交。

## 验收（`check.ts` 锁定，不可改）

1. `packages/core`：`bun ../../.stride/123/check.ts` 与 `bun ../../.stride/122/check.ts` 通过。
2. `packages/core` 中 `bun test test/plugin/provider/claude-agent`（已知两条时间格式比对失败，不在本任务内）与 `bun typecheck`；`packages/app` 中相关测试与 `bun typecheck`。
3. 根目录 `bun run check` 与 `bun run lint:changed` 通过。
4. 主对话另做：隔离的桌面应用里走一遍选择流程并录屏。
