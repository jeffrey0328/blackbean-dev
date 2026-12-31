# #134 黑豆官网：可点原型

## 从哪里接

- 目录 `D:\ProductDev\blackbean-dev`，分支 `blackbean/task-614-website-1850a`（已推送到 origin，并通过合并请求合并到 main；合并请求编号见任务台记录）。
- 任务台：项目 14，任务 #134（内部编号 614），模式为人工验收，进行中。
- 原型 `.stride/134/prototype/index.html`，已挂到任务产出。改 `.stride/134/build/template.html` 后重新生成（`build/build.ts`，再跑 `build/check.ts`），直接改 `index.html` 会被覆盖。
- 首版范围和设计依据见 `.stride/134/plan.md`；截图在 `.stride/134/shots/`。

## 已上线

- 网址 `https://blackbean.jeffrey-hub-private.com`（用户已确认）。服务器上的站点目录是 `/var/www/blackbean`：网页 `index.html`、`media/`（演示和封面，文件名带内容哈希）、`download/`（安卓安装包）。
- 电脑版安装包不在站点目录里，由现有更新站 `/var/www/app/opencode` 提供：`/download/blackbean-<版本>.exe` 和 `/latest.yml`。页面打开时读 `/latest.yml`，自动更新电脑版按钮的链接和“版本、大小”那一行；所以发新版后电脑版不用重新部署网页。
- 更新网页内容：在 `.stride/134/build/` 下运行 `powershell -File deploy.ps1`。它读取 `local.md` 里的服务器和密钥，生成正式版到 `D:\BleackBean-Env\tmp\task134\site`，上传 `media/` 和 `download/`，`index.html` 先传成 `index.html.new` 再覆盖。不删服务器上的旧文件。
- 安卓版安装包和页面上的安卓版版本、大小：要换新包时，先把文件放到 `.stride/133/` 并改 `build.ts` 里的 `androidVersion`，再运行 `deploy.ps1`。更新日志页也是部署时生成的，要重新部署才会变。
- 线上检查：`bun .stride/134/build/live.ts`（两种屏幕、两个客户端，逐段播放、请求失败、下载链接、页面文字）。
- 首次建站做过：创建 `/var/www/blackbean` 和 `/var/www/blackbean-acme`；站点配置 `/etc/nginx/sites-enabled/blackbean`（80 端口跳转到 https，443 端口提供网页和下载）；证书 `/etc/letsencrypt/live/blackbean.jeffrey-hub-private.com/`，有效期到 2027-03-31，由 certbot 定时续期。没有改其他站点的配置、证书和文件。
- 服务器地址和密钥只在 `local.md` 里，不写进仓库。

## 用户已经定的

- 网址 `blackbean.jeffrey-hub-private.com`，以后黑豆相关内容都在这个站上扩展。
- 按黑豆的设计原则（`DESIGN.md`）做，先出可点原型确认再上线。
- 首版原型由 Claude Opus 5.6 执行。用户还没确认。
- 用户决定：之后的执行交给 Haiku，主对话只做判断。
- 页面加一点动效；下载页用切换选 Windows 或安卓，选哪个看哪个的介绍和下载按钮。
- Mac 和苹果（含苹果手机）先不显示。这一条盖过 `plan.md` 里“苹果手机怎么办”和“没有 macOS 版”的内容。
- 演示帧率要高；操作以展示功能和特色为主，按功能点选播放。
- 页面总览视频 `.stride/134/demo.mp4`，重录用 `build/record.ts`。

## 当前页面结构

- 整页是一个从上到下慢慢淡下去的渐变（`body` 上画，没有分隔线和色块交界）；顶栏在最顶上透明，向下滚后淡入一层磨砂。
- 顶部“产品”下拉只列产品名 Agent，点开它再选 Windows 或安卓（悬停、点击、回车都能展开，Escape 先关第二级）。
- 顶栏中间是进度条：电脑版是“对话、提供商、拓展能力”，安卓版是“设备管理、对话”，名称从段标题读取；以视口 35% 处为基准线，往下滑填充前进，点名称跳到那一段。手机宽度下进度条在顶栏第二行。
- 电脑版往下是三段；安卓版上下排，先“设备管理”后“对话”（已不再左右两栏）。
- 段说明和演示说明大多已删，只保留三处：提供商段的说明、派子代理去查的演示、拓展进 @ 列表的演示。标题说不清的地方才需要小字。
- 安卓版版本信息为约 203 千字节（安装包 203128 字节）。
- 已删安装与配对页，以及深浅色按钮（深浅色跟随系统）。安装时的系统拦截提示和配对步骤因此不再出现在页面上。
- 页面里的各段在 `build/build.ts` 的 `parts` 里定义，生成后的 id 为 `desktop-chat`、`desktop-model`、`desktop-extension`、`phone-model`。

## 页面里的功能演示怎么来的

- `.stride/134/media/` 下是 15 段每秒 60 帧的演示及首帧图：电脑版 10 段、安卓版（手机网页）5 段。对话是示例，回复来自本地脚本模型 `build/demo-model.ts`，不联网。
- 当前片段清单：电脑版 conversation、cards、secret、subagent、quote、switch、provider、extension、mention、card；安卓版 connect、devices、conversation、cards、secret。
- 用户点名要的电脑版内容：打码输密码、定时自动化、添加模型服务、引用评论、权限卡和问题卡、子代理、拓展免重启、拓展进 @ 列表、拓展在输入框内放卡片；安卓版要连接电脑、新建对话、对话内功能；两端都要切换设备。
- 准备工作目录（本机现成的在 `D:\BleackBean-Env\tmp\task134`）：7za 解开发布安装包（不要运行安装包本身），`resources/app.asar` 解到 `appdir/`，`opencode-cli.exe`、`opencode-cli.version`、`icons` 放进 `appdir/resources/`；同版本普通 Electron 解到 `electron/`；`demo-extension/build.ts` 构建到 `work-orders/`；`.stride/29/build.mjs`（`VITE_OPENCODE_SERVER_MODE=relay`）构建到 `phone/blackbean/`。
- 起环境：`bun build/demo-world.ts <工作目录> <不存在的临时目录>`（一直运行；含应用、第二台“电脑”、手机中继替身）。录制会改变状态，重录换新目录。
- 录电脑版：`bun build/clips-desktop.ts <窗口句柄> <原片目录> <片段名...>`；录手机：`bun build/clips-phone.ts <原片目录> <片段名...>`；再跑 `python build/encode.py <电脑原片目录> <手机原片目录>`。三者都要先设 `FFMPEG`。
- 录添加模型服务时发现：添加自定义服务后，第一次在输入框换到它的模型不生效，再选一次才生效。没查原因、没改应用；演示停在模型列表。

## 还没做完的

- 安卓安装包已经放在网站服务器上，可从页面下载（文件原在分支 `blackbean/task-610-android-shell-1850a` 的 `.stride/133/`）。
- Windows 安装包没有数字签名（已查证）。安装与配对页已删，页面不再写拦截提示；但这件事本身没有在干净电脑上实测过弹窗。

## 原对话仍在处理

- 域名解析已加好：`blackbean` 的 A 记录指向现有云服务器，2026-12-31 查询生效。
- 服务器上的网站配置、证书和上传已经做完（见“已上线”）。之后改服务器或腾讯云控制台前先确认用户同意。
