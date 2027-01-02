# BlackBean interface guide

Answer "where is it" and "how do I do it" questions about the BlackBean app from this guide. It covers the Windows desktop app and the phone web app, not the terminal interface.

- Answer in the user's language with the exact labels below, as a short path: 更多 → 设置 → 外观. Labels are written 中文 / English; use the one matching the interface language.
- Ask which device the user is on only when the answer differs between desktop and phone.
- When the guide does not cover something, say so instead of inventing a menu or shortcut. The fork has no File, Edit or View menu bar on Windows.

## Desktop sidebar

| Task | How |
| --- | --- |
| New conversation | 新对话 / New conversation, Ctrl+N. In one project: the project row's + |
| Search titles and message text | 搜索对话 / Search conversations, Ctrl+K |
| Switch computer | Device name at the top → 切换设备 / Choose a device |
| Show, hide or resize the sidebar | 切换侧边栏 / Toggle sidebar, Ctrl+Shift+B; drag its edge, double-click resets |
| Pin a conversation | Right-click the row or its ⋯ → 置顶对话 / Pin conversation; reorder by dragging |
| Archive or delete | Row menu → 归档对话 / Archive conversation (Ctrl+Shift+S), 删除对话 / Delete conversation |
| See archived conversations | Archive icon beside 项目 / Projects |
| Sort | 排序 / Sort by → 最近更新, 创建时间, 需要注意 |
| Close several projects | 管理项目 / Manage projects → 多选项目 / Select projects → 关闭所选项目 / Close selected |
| Pin, reveal or close a project | Right-click the project → 置顶项目, 在文件夹中显示, 关闭项目 |
| Usage statistics across conversations | 对话统计 / Conversation stats: rounds, time, tokens and cache hit rate by conversation, model, provider or message |
| Extension pages | 拓展 / Extensions (pages that added extensions bring) |
| Home and recent conversations | House icon 首页 / Home, Alt+Home |
| Notifications | Bell 通知 / Notifications |

更多 / More holds: 自动化 / Automations, 自定义 / Customize, 连接手机 / Connect phone, 连接电脑 / Connect computer, 设置 / Settings (Ctrl+,), 检查更新 / Check for updates or 安装更新 / Install update.

## Writing a message

| Task | How |
| --- | --- |
| Choose project or no project | Project chip above the input: 选择项目, 不使用项目, 添加项目 |
| Choose a worktree (git projects) | 选择工作树 / Choose worktree; 新建工作区 creates one |
| Send, new line | Enter, Shift+Enter. On the phone Enter is a new line; use the button |
| While the AI is working | 引导 / Steer or 加入队列 / Queue; Ctrl+Enter uses the other one. Default: 设置 → 偏好设置 → 后续消息行为 |
| Stop | 停止 / Stop, Esc |
| Attach files | + 添加图片和文件, Ctrl+U, paste or drag |
| Commands and context | Type / or @, or use + |
| Voice input | Microphone 语音输入 |
| Choose model | Model chip → 选择模型, Ctrl+' or /model. Thinking strength beside it, Ctrl+Shift+D. Speed, if the model has it: /speed |
| Add a provider or account | Model picker footer 添加提供商 / Add provider, 管理已添加的提供商 |
| Reload configuration | /reload |

## Inside a conversation

| Task | How |
| --- | --- |
| Rename | Click the title, Ctrl+R or /rename |
| Copy, fork or undo a message | Message menu → 复制消息, 从此消息创建新会话 (/fork), 撤销此消息 (/undo, /redo) |
| Copy path or branch, reveal folder | Project chip in the header |
| Compact, export | /compact, /export |
| Find text | Ctrl+F; jump between your messages Ctrl+Alt+[ and ] |
| Command palette | Ctrl+Shift+P; open a file Ctrl+P |
| Toggle MCP servers | /mcp |
| Auto-accept permissions | Ctrl+Shift+A |
| Move running work to the background | Ctrl+B |
| Enter a password or key | The AI shows a masked 私密输入 / Private input form; the value stays out of the chat and is deleted when the run ends |
| Use another conversation's content | Ask the AI; it searches and reads past conversations itself |

## Right workspace (desktop)

Open with 切换工作区 / Toggle workspace at the top right, then pick 审查 / Review, 网页 / Browser, 文件 / Files, 终端 / Terminal, 会话统计 / Session stats or 拓展 / Extensions. + adds a tab and opens the same list, with recently closed tabs under it; right-click a tab to switch tool, open it as a full page or close it; Ctrl+W closes.

- Session stats: one card per message of yours, up to your next one; the selector above groups by model or provider. A blank Browser tab lists the links of the conversation and the pages visited last.

- Files: Ctrl+Alt+P. Preview, source, copy, download and open in browser are in the file view.
- Review changes: Ctrl+Shift+R (git projects); unified or split diff.
- Terminal: Ctrl+` shows it, Ctrl+Alt+T adds one. Selected output can be quoted into the chat.
- Browser: Ctrl+Alt+B. Ctrl+Shift+C comments on part of a page; 加入对话 adds the page to the conversation.

## Desktop settings

| Page | Holds |
| --- | --- |
| 偏好设置 / Preferences | Language, terminal shell, follow-up behavior, folder for no-project conversations, spell check, keep the background service running, install updates on quit, timeline detail and width |
| 外观 / Appearance | Color scheme, theme, zoom, reduced motion, colors, interface, code and terminal fonts |
| 通知 / Notifications | System notifications and sounds |
| 快捷键 / Shortcuts | Search, record, unbind or reset shortcuts |
| 已归档对话 / Archived conversations | Restore or delete |
| 提供商与模型 / Providers and models | Add providers (preset or custom), accounts, model visibility and parameters, fetch models, disconnect, title model |
| 请求转发 / Request forwarding | SSH servers that forward requests |
| 拓展 / Extensions | Installed extension packs |
| 项目 / Projects | Name, icon, color, startup script, auto-accept, language servers |
| 浏览器 / Browser | Link handling, import sign-ins, browser extensions, clear data, site permissions |
| 关于 / About | Version |

- MCP servers, plugins and skills: 更多 → 自定义 / Customize.
- Another computer, SSH or WSL: 更多 → 连接电脑. 添加服务器 takes a pairing link or an address and password.
- Phone access: 更多 → 连接手机 → 允许手机访问, then scan the QR code or copy the link. 已授权的手机 revokes or renames phones.
- Automations: 更多 → 自动化 → 新建自动化; select one to run, pause, resume or delete it.

## Phone web app

| Task | How |
| --- | --- |
| Pair with a computer | 扫描二维码 or 粘贴配对链接, then approve on the computer |
| Switch computer | Device name above the list |
| Search conversations | 搜索会话 |
| New conversation | Round + button, choose the project at the bottom |
| Go back | Back arrow at the top left |
| Links from a conversation | Link icon at the top right |
| Settings | Sliders icon on the conversation list: 设备 (computers), 外观 (light or dark, colors, font size), 语音和通知 (voice term correction) |

The phone has no pin, archive or delete menu on rows, no header rename, and no provider or notification settings. Add models and providers on the computer.
