# #137 “获取的模型”窗口可以取消已添加的模型（执行者用）

## 规则

- 工作目录只用 `D:\ProductDev\blackbean-dev\.worktrees\137`（分支 `blackbean/task-137-model-uncheck`）。其他目录不要改。
- 仓库根和各目录的 `AGENTS.md` 适用；改可见界面前读 `DESIGN.md`；改状态机按 `packages/app/AGENTS.md` 的状态机规则；写测试前读 `.opencode/skills` 里对应技能。
- 不许重启用户正在用的应用和后台服务，不碰它们的数据。录屏只用隔离环境。不许 `bun pm trust`、不下载 Electron。
- 不改版本号、不建合并请求、不合并、不发布。做完本地提交并 `git push -u origin blackbean/task-137-model-uncheck`。
- 缺路径或要做选择时停下上报。命令超过 15 分钟没结束按挂住处理。
- bun：`D:\BleackBean-Env\bun\node_modules\bun\bin\bun.exe`；依赖和缓存不要装到 C 盘。

## 现状

- 窗口是 `packages/app/src/settings/providers/model-fetch-dialog.tsx`。已添加的模型勾选且禁用，右侧写“已添加”。
- 两处使用：`custom-form.tsx`（添加/编辑连接的表单，模型行在 `custom-form-machine.ts`，事件 `models.fetch.toggled` / `applied`）和 `model-library.tsx`（已保存服务的模型管理）。

## 要做的行为

1. 已添加的模型可以取消勾选。取消后右侧文字从“已添加”变为“将移除”（新键 `settings.providers.custom.models.fetch.removing`，en `Will be removed`，zh `将移除`）。再勾回来恢复“已添加”。
2. 只有点“填入选中”才生效：取消勾选的模型从列表里删掉，新勾选的照旧填入。点“取消”或关窗口，什么都不变。
3. “填入选中”在有新增或有移除时可点；两者都没有时不可点。
4. 手工填的、不在获取结果里的模型行一律不动。重新勾回（还没点确认）的模型保留原来的参数。
5. 表单（`custom-form`）：移除就是删掉对应模型行；全部删光后按现有规则留一个空行。表单本身仍需点保存才写入，不另弹删除确认。
6. 模型管理（`model-library`）：如果它本来就能删除某个模型，这里的移除走同一套删除操作；本来删不了的（例如内置免费模型）保持禁用。如果它根本没有删除模型的现成操作，保持原样不改，并在汇报里说明。
7. 按钮文案、布局、搜索框下的已选标签不改。

## 验收

1. `packages/app` `bun typecheck`、仓库根 `bun run check`、`bun run lint:changed origin/main` 全部通过。
2. 给状态机补最少的单测（移除、移除后勾回、取消不生效、删光留空行），跑相关单测通过。
3. 录屏（电脑版桌面应用，中文界面）：设置 → 提供商与模型 → 添加连接 → 获取模型 → 选几个填入 → 再次获取 → 取消一个已添加的 → 填入选中 → 模型行少了它。办法同 #136：`D:\BleackBean-Env\tmp\task134` 的 `electron\` 和 `appdir\` 复制到 `D:\BleackBean-Env\tmp\task137\`，用本分支桌面端构建替换 `appdir\out\`，用 `.stride/134/build/demo-world.ts` 起隔离环境，窗口录制（参考 `.stride/134/build/clips-desktop.ts`）。
   - 录屏前先确认端口 9533、9534、9540、9550 没被占用。被占用说明另一个录制在进行：先把代码和检查做完并提交，再停下汇报“等端口”，不要结束别人的进程。
   - 产物 `.stride/137/demo.mp4`，另截一张“将移除”状态的图 `.stride/137/removing.png`。

## 任务台（内部任务编号 617）

登记录屏为产出；一条验收条目（大白话写看到什么算通过，附录屏和截图）；一句话结论。任务保持进行中。

## 汇报

中文简短写：改了哪些文件、模型管理那处怎么处理的、检查原样输出、录屏路径、提交号、拿不准的地方。
