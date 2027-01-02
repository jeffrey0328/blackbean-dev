# #134 改版收尾交接单（执行者用）

## 执行规则

- 按步骤做，只动本单列出的文件；缺路径或要做选择时停下来上报，不要猜。
- 不推送、不改版本号、不写 DEVLOG；不动服务器和腾讯云控制台，不上线。
- 不碰用户正在用的应用、后台服务和数据；`packages/android/` 是别的任务的，别动、别提交。
- 不要用映射盘符。命令用 PowerShell，不要用 `echo` 分隔符串命令。
- 做完用中文简短汇报：改了什么、检查原样输出、没做完的。

## 现状

- 目录 `D:\ProductDev\blackbean-dev`，分支 `blackbean/task-614-website-1850a`。
- 页面由 `.stride/134/build/template.html` + `build/build.ts` 生成到 `prototype/index.html`（不要直接改生成结果）。
- 演示录屏已经录好并剪好（`.stride/134/media/`），不用重录、不用重跑 `encode.py`。
- bun：`D:\BleackBean-Env\bun\node_modules\bun\bin\bun.exe`。
- ffmpeg：`C:\Users\Administrator\AppData\Local\Programs\Python\Python314\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v9.0.2.exe`。
- 跑 `record.ts` 前设 `PLAYWRIGHT_BROWSERS_PATH=D:\BleackBean-Env\playwright`。

## 步骤

1. `build/template.html`：之前删卡片样式时误删了两条规则。在 `.after { margin-top: 16px; }` 之前补回：
   ```css
   .get .button, .closing .button { min-width: 300px; min-height: 52px; border-radius: 15px; font-size: 16px; }
   .facts { margin-top: 12px; color: var(--muted); font-size: 14px; line-height: 1.6; }
   ```
2. 同一文件：`.get` 规则加 `padding-inline: 20px`（现在手机上下载按钮贴着屏幕两边）。窄屏规则里的 `.get { padding-bottom: 56px; }` 保留。
3. 同一文件脚本里“全屏”按钮：`requestFullscreen` 不存在时改调 `demo.video.webkitEnterFullscreen()`。
4. `build/build.ts`：`provider` 那条演示的说明改为 `获取模型后参数自动带出，每个模型可以单独调整，点一下换一条连接。`
5. 删掉临时文件 `.stride/134/build/probe.ts`，以及过期截图 `.stride/134/shots/` 和 `shots/full/` 里名字以 `download-`、`install-` 开头的、以及 `feature-` 开头的文件。
6. 运行 `build/build.ts`，再运行 `build/check.ts`（约几分钟，超时给 900000 毫秒）。必须输出 `all checks passed`；不过就修页面（不许放宽检查条件），两轮仍不过则停下上报。
7. 运行 `C:\Users\Administrator\AppData\Local\Temp\opencode\mobile.ts` 和同目录 `fit.ts` 截图（输出在 `D:\BleackBean-Env\tmp\task134`），逐张看：手机上下载按钮两边有留白、版本说明是浅灰色、没有横向滚动；电脑常见尺寸下安卓版左右两栏中间有分隔线。
8. 运行 `build/record.ts` 生成 `.stride/134/demo.webm`，用 ffmpeg 转成 `.stride/134/demo.mp4`（`-c:v libx264 -pix_fmt yuv420p -movflags +faststart`），删掉 webm。抽几帧确认录到了：产品下拉、电脑版三段标题、换到安卓版两栏。
9. 更新 `.stride/134/handoff.md`（中文）：页面现结构（见下面结论）、已删的安装与配对页和深浅色按钮、新的片段清单（电脑版 conversation、cards、secret、subagent、quote、switch、provider、extension、mention、card；安卓版 connect、devices、conversation、cards、secret）、用户决定“执行交给 Haiku，主对话只做判断”。
10. 任务台（内部任务编号 614，工具在 `execute` 里的 `tools.stride`，先用 `search` 查签名）：
    - 清掉旧产出，登记 `prototype/index.html` 和 `demo.mp4`（大文件用 `create_upload_ticket` 上传）。
    - 删掉旧验收条目（编号 2129、2130）和旧结论备注，按下面新建。删不掉就停下上报。
    - 条目一：`页面结构：顶部“产品”下拉里有 Agent，可选电脑版或安卓版；页面名称是 BlackBean；电脑版往下是“对话、提供商、拓展能力”三段；安卓版是“设备管理、对话”两栏，手机上改成上下排。通过标准：常见电脑和手机屏幕上排版完整、不横向滚动。` 附图 `shots/` 里 `agent-1440x900-light.png`、`android-1440x900-light.png`、`android-390x844-light.png`。
    - 条目二：`演示：电脑版 10 段、安卓版 5 段实际操作录屏。通过标准：滑到哪段播哪段、可以暂停，能看到切换设备接着看另一台的对话、添加备用连接并单独改一个模型的参数。` 附 `demo.mp4`。
    - 结论备注：`页面按最新要求重排好，还是原型，未上线。电脑和手机屏幕上都能完整显示；手机上看电脑版录屏字很小，需要点“全屏”。安装与配对页已删，安装时系统拦截提示和配对步骤因此不再出现在页面上。`
    - 任务保持进行中，不提交验收。
11. 本地提交（不推送）：只暂存 `.stride/134/`，提交信息 `feat(site): restructure the product page around headed demo sections`。

## 验收

- `check.ts` 输出 `all checks passed`。
- 上面第 7、8 步的画面符合描述。
- `git status` 里 `.stride/134/` 已无未提交改动。
