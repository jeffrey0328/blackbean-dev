# #122 Claude Agent 沿用 Claude 设置里的 env

分支：`blackbean/task-122-claude-settings-env-f891`。只在此检出里改，不切分支、不提交、不升版本号。

## 问题

黑豆用 `settingSources: []` 启动 `claude`，`settings.json` 的 `env`（中转地址、密钥、模型对应）因此丢失，退回旧的官方登录，返回 401。

## 做法（已定，不要另选）

`packages/core/src/plugin/provider/claude-agent/`：

1. `claude/io.ts`：`Interface` 增加同步的 `settingsEnv(configDir): Record<string, string>`。`real` 读 `<configDir>/settings.json` 的 `env`，只取字符串值；文件缺失或解析失败返回 `{}`（容忍 BOM）。解析按仓库风格用 Effect Schema。
2. `claude/query-options.ts`：新增 `launchEnv(connection, io)`：先 `withoutDefaultFolder`；设置目录为 `连接的 CLAUDE_CONFIG_DIR ?? io.env().CLAUDE_CONFIG_DIR ?? ~/.claude`；返回 `{ ...settingsEnv, ...connection }`。
   - settings 里的 `CLAUDE_CONFIG_DIR` 丢弃。
   - 连接（黑豆配置）只要设了 `ANTHROPIC_BASE_URL`、`ANTHROPIC_API_KEY`、`ANTHROPIC_AUTH_TOKEN` 之一，settings 里这三项全部丢弃，避免把密钥发到别的地址。
   - 优先级：系统环境 < settings env < 黑豆配置 < `ISOLATION_ENV`。`settingSources: []` 不变。
3. 启动 `claude` 的三处改用 `launchEnv`：`claude/status.ts` 的 `refresh`、`claude/sessions.ts` 的 `run`（没有 `asked.connection` 时也要带上）、`websearch.ts`。`status.report` 只比较文件夹，不改。
4. `provider.ts` 判断计价用的 `baseURL` 时，也要认 settings env 里的地址（自定义地址显示 $0）。
5. `test/plugin/provider/claude-agent/lib/fake-io.ts` 增加 `settingsEnv`（默认返回 `{}`，可由参数传入）；补单元测试覆盖：读取、优先级、凭据丢弃、坏文件。
6. 文档：`specs/v2/claude-agent-provider.md`、`services/site/src/docs/content/claude-agent.mdx` 与 `zh/claude-agent.mdx` 中“不读 Claude 设置”的说法改为“只读 `settings.json` 的 `env`”。不增删标题；站点文案不用冒号。

不加任何开关。不写用户电脑上的任何文件或环境变量。日志里不得出现密钥。

## 验收（`check.ts` 锁定，不可改）

1. 从 `packages/core` 运行 `bun ../../.stride/122/check.ts` 全部通过（需要本机 `claude`）。
2. `packages/core` 中 `bun test test/plugin/provider/claude-agent` 与 `bun typecheck` 通过。
3. 仓库根 `bun run check` 通过。
