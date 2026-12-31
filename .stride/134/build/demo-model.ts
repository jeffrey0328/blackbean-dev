// A scripted local model for the site's demos: no network, no account, the same replies on every take.
type Message = { role: string; content: unknown }
type Call = [tool: string, input: object]
type Script = { when: string; title: string; calls?: Call[]; reply: string; delay?: number }

// Run by demo-world.ts as its own process, so the script can change without restarting the app.
if (import.meta.main) {
  const [home, work] = process.argv.slice(2)
  serveModel(9534, {
    project: `${home}/产品设计`,
    config: `${home}/config/opencode/opencode.json`,
    extension: `${work}/work-orders`,
  })
}

const text = (content: unknown) =>
  typeof content === "string" ? content : Array.isArray(content) ? content.map((part: { text?: string }) => part.text ?? "").join("") : ""

export function serveModel(port: number, paths: { project: string; config: string; extension: string }) {
  const slash = (value: string) => value.replaceAll("\\", "/")
  const page = `${slash(paths.project)}/index.html`
  // What the user can type, the tool calls it takes and the closing reply. The first match wins, so the more
  // specific triggers come first.
  const scripts: Script[] = [
    { when: "<background-result", title: "检查首页错别字", reply: "子代理查完了：首页的文字没有错别字。" },
    {
      when: "【子任务】",
      title: "检查首页错别字",
      calls: [["read", { path: page }]],
      reply: "检查完了：标题和介绍两处文字都没有错别字。",
      delay: 2500,
    },
    {
      when: "错别字",
      title: "检查首页错别字",
      calls: [
        [
          "subagent",
          { agent: "explore", model: "demo/demo#medium", description: "检查首页错别字", prompt: `【子任务】读一下 ${page}，看看有没有错别字。` },
        ],
      ],
      reply: "已经派一个子代理去查了，查完会告诉你。",
    },
    {
      when: "登录测试服务器",
      title: "登录测试服务器",
      calls: [
        [
          "request_secret",
          { secrets: [{ name: "server_password", label: "测试服务器的密码", reason: "只在这次回复里用来登录，不会进聊天记录" }] },
        ],
      ],
      reply: "密码收到了，只存在这次运行的临时文件里，聊天记录里看不到。",
    },
    {
      when: "整理发布说明",
      title: "整理发布说明",
      calls: [
        [
          "question",
          {
            questions: [
              {
                question: "发布说明写给谁看？",
                header: "读者",
                options: [
                  { label: "普通用户", description: "只写看得见的变化" },
                  { label: "开发者", description: "带上接口和配置的改动" },
                ],
              },
            ],
          },
        ],
        ["shell", { command: "git log --oneline -5", description: "查看最近的提交" }],
      ],
      reply: "按普通用户的口吻整理好了：首页多了一个下载按钮。",
    },
    {
      when: "装上工单",
      title: "装上工单拓展",
      calls: [
        [
          "edit",
          {
            path: slash(paths.config),
            oldString: '"experimental"',
            newString: `"plugins": ["${slash(paths.extension)}"], "experimental"`,
          },
        ],
      ],
      reply: "装好了，不用重启。右侧工作区的“+”里现在多了“工单”。",
    },
    {
      when: "加一个下载按钮",
      title: "首页加下载按钮",
      calls: [
        ["read", { path: page }],
        ["edit", { path: page, oldString: "</p>", newString: '</p>\n  <a class="button" href="#download">下载</a>' }],
      ],
      reply: "加好了。首页介绍文字下面多了一个“下载”按钮，改动可以在右侧查看。",
    },
    { when: "先做这一条", title: "首页改版建议", reply: "好的，先做这一条：把下载按钮移到第一屏，介绍文字放在它上面。" },
    {
      when: "首页可以怎么改",
      title: "首页改版建议",
      reply: "可以先改这三处：\n\n1. 把下载按钮放到第一屏。\n\n2. 介绍文字缩短到两行。\n\n3. 手机上把截图放到按钮下面。",
    },
    { when: "@工单12", title: "处理工单 12", reply: "工单 12 是首页按钮在手机上点不动。我先检查按钮的点击范围。" },
    { when: "work order", title: "处理工单", reply: "收到这张工单卡片。我从首页按钮的点击范围开始查。" },
    { when: "发布前要做什么", title: "整理发布清单", reply: "发布前三件事：\n\n1. 改版本号。\n\n2. 写发布说明。\n\n3. 装一遍安装包。" },
    { when: "今天要做什么", title: "今天要做什么", reply: "今天有两件事：改首页按钮文字，检查手机版排版。" },
    {
      when: "每天 9 点帮我",
      title: "每天汇总改动",
      calls: [
        [
          "execute",
          {
            code: 'return await tools.automation.create({ name: "每天汇总改动", trigger: { type: "cron", cron: "0 9 * * *" }, action: { type: "prompt", prompt: "汇总今天的改动" } })',
          },
        ],
      ],
      reply: "已建好“每天汇总改动”：每天 9 点跑一次。",
    },
    { when: "汇总今天的改动", title: "每天汇总改动", reply: "今天的改动：首页加了下载按钮，文字改成了“立即下载”。" },
  ]

  return Bun.serve({
    port,
    hostname: "127.0.0.1",
    async fetch(request) {
      if (request.url.endsWith("/models")) {
        // A second endpoint lists well-known model names, so the app can fill their limits from its catalog.
        const ids = request.url.includes("/relay/")
          ? ["claude-sonnet-4-5", "gpt-5", "gemini-2.5-pro"]
          : ["sample-fast", "sample-pro", "sample-code"]
        return Response.json({ object: "list", data: ids.map((id) => ({ id, object: "model" })) })
      }
      if (!request.url.endsWith("/chat/completions")) return new Response("{}", { status: 404 })
      const body: { messages: Message[]; tools?: unknown[] } = await request.json()
      // The app adds its own notices in the user's role, for example after a config change; they are not the request.
      const typed = (message: Message) => message.role === "user" && !text(message.content).startsWith("<system")
      const last = body.messages.findLastIndex(typed)
      // Quotes and references arrive as extra parts or messages before what the user typed.
      const answered = body.messages.findLastIndex((message, index) => index < last && message.role === "assistant")
      const said = body.messages
        .slice(answered + 1)
        .filter(typed)
        .map((message) => text(message.content))
        .join("\n")
      const script = scripts.find((item) => said.includes(item.when))
      const step = body.messages.slice(last + 1).filter((message) => message.role === "tool").length
      const call = body.tools ? script?.calls?.[step] : undefined
      // A request without tools is the app asking for a conversation title.
      const reply = body.tools ? (call ? "" : (script?.reply ?? "好的。")) : (script?.title ?? "新对话")

      const chunk = (delta: object, finish: string | null = null) =>
        `data: ${JSON.stringify({ id: "demo", object: "chat.completion.chunk", created: 0, model: "demo", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`
      return new Response(
        new ReadableStream({
          async start(controller) {
            const send = (value: string) => controller.enqueue(new TextEncoder().encode(value))
            await Bun.sleep(body.tools ? (script?.delay ?? 600) : 100)
            for (const piece of reply.match(/[\s\S]{1,2}/gu) ?? []) {
              send(chunk({ role: "assistant", content: piece }))
              await Bun.sleep(35)
            }
            if (call)
              send(chunk({ tool_calls: [{ index: 0, id: `call_${Date.now()}`, type: "function", function: { name: call[0], arguments: JSON.stringify(call[1]) } }] }))
            send(chunk({}, call ? "tool_calls" : "stop"))
            send("data: [DONE]\n\n")
            controller.close()
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      )
    },
  })
}
