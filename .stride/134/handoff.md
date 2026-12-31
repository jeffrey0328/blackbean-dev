# #134 黑豆官网：交给新对话做可点原型

## 从哪里接

- 目录 `D:\ProductDev\blackbean-dev`，分支 `blackbean/task-614-website-1850a`（原型已提交，未推送）。
- 任务台：项目 14，任务 #134（内部编号 614），模式为人工验收，进行中。
- 原型 `.stride/134/prototype/index.html`，已挂到任务产出。改 `.stride/134/build/template.html` 后重新生成，直接改 `index.html` 会被覆盖。
- 首版范围和设计依据见 `.stride/134/plan.md`；截图在 `.stride/134/shots/`。

## 用户已经定的

- 网址 `blackbean.jeffrey-hub-private.com`，以后黑豆相关内容都在这个站上扩展。
- 按黑豆的设计原则（`DESIGN.md`）做，先出可点原型确认再上线。
- 首版原型由 Claude Opus 5.6 执行。用户还没看，没有确认也没有改意见。

## 还没做完的

- 电脑版截图没放：现成的 `.stride/29/desktop-home.png` 是旧界面，要补当前界面的中文截图。
- 电脑端配对弹窗写“用手机相机扫”，安卓版要用应用里的扫码框；网页按后者写。
- 安卓安装包还没有公开下载地址，准备放在网站服务器上。文件在分支 `blackbean/task-610-android-shell-1850a` 的 `.stride/133/`。
- Windows 安装时是否弹安全提示没有查证，页面没写。

## 原对话仍在处理

- 域名解析已加好：`blackbean` 的 A 记录指向现有云服务器，2026-12-31 查询生效。
- 服务器上的网站配置、证书和上传还没做。新对话不要同时改服务器或腾讯云控制台。
- 原型确认后才上线。
