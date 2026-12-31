# #134 黑豆官网：可点原型

## 从哪里接

- 目录 `D:\ProductDev\blackbean-dev`，分支 `blackbean/task-614-website-1850a`（原型已提交，未推送）。
- 任务台：项目 14，任务 #134（内部编号 614），模式为人工验收，进行中。
- 原型 `.stride/134/prototype/index.html`，已挂到任务产出。改 `.stride/134/build/template.html` 后重新生成（`build/build.ts`，再跑 `build/check.ts`），直接改 `index.html` 会被覆盖。
- 首版范围和设计依据见 `.stride/134/plan.md`；截图在 `.stride/134/shots/`。

## 用户已经定的

- 网址 `blackbean.jeffrey-hub-private.com`，以后黑豆相关内容都在这个站上扩展。
- 按黑豆的设计原则（`DESIGN.md`）做，先出可点原型确认再上线。
- 首版原型由 Claude Opus 5.6 执行。用户还没确认。
- 页面加一点动效；下载页用切换选 Windows 或安卓，选哪个看哪个的介绍和下载按钮。
- Mac 和苹果（含苹果手机）先不显示。这一条盖过 `plan.md` 里“苹果手机怎么办”和“没有 macOS 版”的内容。
- 演示视频 `.stride/134/demo.mp4`，重录用 `build/record.ts`。

## 页面里的两段操作演示怎么来的

- `.stride/134/media/` 下是电脑版和手机的演示视频及首帧图。内容是示例数据，回复来自本地脚本模型 `build/demo-model.ts`，不联网。
- 准备工作目录：7za 解开发布安装包（不要运行安装包本身），把其中的 `resources/app.asar` 解到 `appdir/`，再把 `opencode-cli.exe`、`opencode-cli.version`、`icons` 放进 `appdir/resources/`；同版本的普通 Electron 解到 `electron/`。本机现成的在 `D:\BleackBean-Env\tmp\task134`。
- 起应用：`bun build/desktop-demo.ts <工作目录> <不存在的临时目录>`（一直运行）。每录一遍换一个新目录。
- 录电脑版：`bun build/desktop-drive.ts <窗口句柄> <窗口进程号> <原片.mp4>`，先设 `FFMPEG`。
- 录手机：先用 `.stride/29/build.mjs` 构建手机网页（`VITE_OPENCODE_SERVER_MODE=relay`），再跑 `bun build/phone-demo.ts <构建上级目录> <临时目录> <视频目录>`。
- 原片要裁掉开头的等待和电脑版 1 像素窗口边框后放进 `media/`。

## 还没做完的

- 安卓安装包还没有公开下载地址，准备放在网站服务器上。文件在分支 `blackbean/task-610-android-shell-1850a` 的 `.stride/133/`。
- Windows 安装包没有数字签名（已查证）。页面写的拦截提示是按系统常见行为写的条件句，没有在干净电脑上实测过弹窗。

## 原对话仍在处理

- 域名解析已加好：`blackbean` 的 A 记录指向现有云服务器，2026-12-31 查询生效。
- 服务器上的网站配置、证书和上传还没做。新对话不要同时改服务器或腾讯云控制台。
- 原型确认后才上线。
