# #136 密码打码输入卡改成提问卡样式（执行者用）

## 规则

- 工作目录只用 `D:\ProductDev\blackbean-dev\.worktrees\136`（分支 `blackbean/task-136-secret-card`）。主检出目录不要改。
- 仓库根和各目录的 `AGENTS.md` 适用；改可见界面前读 `DESIGN.md`。
- 不许重启用户正在用的应用和后台服务，不碰它们的数据。录屏只用隔离环境。
- 不改版本号、不建合并请求、不合并、不发布。做完本地提交并 `git push -u origin blackbean/task-136-secret-card`，停下等主对话验收。
- 缺路径或要做选择时停下上报。命令超过 15 分钟没结束按挂住处理。
- bun：`D:\BleackBean-Env\bun\node_modules\bun\bin\bun.exe`；缓存和依赖不要装到 C 盘。

## 现状

- 密码卡是通用表单卡 `packages/app/src/session/requests/session-elicitation-dock.tsx`，靠 `metadata.kind === "secret"` 区分。
- 提问卡分两套：`session-question-dock.tsx` 按 `settings.appearance.conversationSidebar()` 选电脑版（`session-question-dock-windows.tsx` + `.css`）或其他（`session-question-dock-classic.tsx`，`composer` 打开时样式在 `question-answer-composer.css`，手机版走这套）。
- 字段值的处理在 `elicitation-controller.ts` / `elicitation-machine.ts`，行为不改。

## 要做的样子

只改密码卡（`kind === "secret"`），其他表单卡一律不变。能复用提问卡现有样式就复用，不要另抄一份颜色和尺寸。

### A. 电脑版（conversationSidebar 为真）：和电脑版提问卡一套
- 单张圆角卡，宽度、内边距、边框、阴影与提问卡相同；不再有下方那层灰色托盘。
- 标题行：图标（有锁图标用锁，没有用提问卡同款）+ “私密输入”，右侧同款收起箭头；收起后显示第一个字段名，点开恢复。
- 正文：现有那句隐私说明用次要色小字；每个字段：字段名用提问卡问题文字的样式，用途说明用次要色，下面一行输入框做成提问卡“或者，输入自己的答案”那一行的样子（浅底圆角、左侧图标、聚焦描边），类型仍是密码框。
- 底部：分隔线；左侧“跳过”（用提问卡同一个文案键，行为是现在的关闭），右侧“提交”用提问卡推进按钮样式，字段没填全时不可点。

### B. 手机版及经典布局且新版提问界面打开（`settings.general.questionComposer()`）：和手机提问卡一套
- 上面一张卡：第一行是字段名（提问卡问题文字的位置），右上角同款 ×（关闭）；下面是用途说明和隐私说明（次要色）。
- 下面一条输入栏，和手机提问卡底栏一样：左“忽略”（用提问卡同一个文案键，行为是关闭）、中间密码输入框、右侧与提问卡同款的发送按钮。
- 有多个字段时：输入框依次放在卡里，底栏只留两个按钮。

### C. 经典布局且新版提问界面关闭
保持现状。

键盘行为保持：回车提交、Esc 关闭；进卡时焦点落在第一个密码框（手机触摸屏不要自动弹键盘，按提问卡现有做法）。新增可见文字只加英文 i18n 键。

## 验收

1. 在 `packages/app` 跑 `bun typecheck`；仓库根跑 `bun run check` 和 `bun run lint:changed`，全部通过。
2. 按 `.opencode/skills` 里对应测试技能，给能观察到的行为补最少的测试（已有用例能扩就扩，不为样式写测试）。
3. 改动前后对比录屏，用隔离环境（脚本参考 `.stride/134/build/demo-world.ts`、`demo-model.ts`，其中对 agent 说“帮我登录测试服务器检查一下版本”出密码卡，“帮我整理发布说明”出提问卡）：
   - 电脑版：用本分支代码打出的隔离解包桌面应用做桌面窗口录制（工作目录放 `D:\BleackBean-Env\tmp\task136`），演示提问卡、密码卡、输入并提交、收起再展开。
   - 手机版：本分支的手机网页构建，390×844，同样两张卡。
   - 产物：`.worktrees/136/.stride/136/demo-desktop.mp4`、`demo-phone.mp4`，以及改前改后各一张对比图（改前用主分支或现有录屏帧）。
4. 浅色、深色各截图一张确认两张卡一致。

## 任务台（内部任务编号 616）

登记两段录屏为产出；验收条目两条（电脑版、手机版各一条，用大白话写看到什么算通过，附对应录屏或对比图）；结论一句话写实际结果。任务保持进行中。

## 汇报

中文简短写：改了哪些文件、检查原样输出、录屏路径、提交号、拿不准的地方。
