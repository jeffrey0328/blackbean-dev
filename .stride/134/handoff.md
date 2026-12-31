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

## 电脑版截图怎么来的

- `.stride/134/desktop-home.png` 取自 1.3.0 发布安装包解出的程序，独立的临时用户目录，对话是示例数据。
- 重截：`bun .stride/134/build/desktop-demo.ts <解出的程序目录> <不存在的临时目录>`，再用 `python .stride/134/build/desktop-shot.py <窗口句柄> <输出.png>`。
- 不要运行安装包本身，用 7za 解开即可。

## 还没做完的

- 安卓安装包还没有公开下载地址，准备放在网站服务器上。文件在分支 `blackbean/task-610-android-shell-1850a` 的 `.stride/133/`。
- Windows 安装包没有数字签名（已查证）。页面写的拦截提示是按系统常见行为写的条件句，没有在干净电脑上实测过弹窗。

## 原对话仍在处理

- 域名解析已加好：`blackbean` 的 A 记录指向现有云服务器，2026-12-31 查询生效。
- 服务器上的网站配置、证书和上传还没做。新对话不要同时改服务器或腾讯云控制台。
- 原型确认后才上线。
