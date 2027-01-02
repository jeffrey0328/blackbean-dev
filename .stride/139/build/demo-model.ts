// A scripted local model: no network, no account, the same replies on every take.
type Message = { role: string; content: unknown }
type Call = [tool: string, input: object]
type Script = { when: string; title: string; calls?: Call[]; reply: string }

const other = process.argv[2]!.replaceAll("\\", "/")

const scripts: Script[] = [
  {
    when: "发布计划",
    title: "安排本周发布",
    calls: [
      [
        "question",
        {
          message:
            "## 我理解的发布计划\n\n1. **范围：** 只发布首页改版和下载按钮，其他改动放到下周。\n2. **时间：** 周四下午发布，周五观察一天。\n3. **检查：** 发布前装一遍安装包，确认能正常打开。",
          questions: [
            {
              question: "上面这份计划对吗？",
              header: "确认计划",
              options: [
                { label: "对，照这样做", description: "马上开始准备" },
                { label: "要改", description: "说一下改哪条" },
              ],
            },
          ],
        },
      ],
    ],
    reply: "好，按这份计划准备。",
  },
  {
    when: "通知谁",
    title: "安排本周发布",
    calls: [
      [
        "question",
        {
          message: "发布后我打算给两类人发通知：**内部同事**发一条简短说明，**老用户**发一封更新邮件。",
          questions: [
            {
              question: "通知名单这样可以吗？",
              header: "通知名单",
              options: [
                { label: "可以", description: "按上面发" },
                { label: "只发内部", description: "暂不打扰用户" },
              ],
            },
          ],
        },
      ],
    ],
    reply: "好，通知的事先放着。",
  },
  {
    when: "新开一个对话",
    title: "安排本周发布",
    calls: [
      [
        "execute",
        {
          code: `return await tools.opencode.session.create({ title: "检查安装说明", directory: ${JSON.stringify(other)}, model: "demo/pro#high", prompt: "检查一下安装步骤" })`,
        },
      ],
    ],
    reply: "已在「发布工具」项目里开好对话「检查安装说明」，用的是示例推理模型、高强度。",
  },
  { when: "检查一下安装步骤", title: "检查安装说明", reply: "安装步骤看过了：先下载安装包，再双击安装，打开后登录即可。" },
]

const text = (content: unknown) =>
  typeof content === "string"
    ? content
    : Array.isArray(content)
      ? content.map((part: { text?: string }) => part.text ?? "").join("")
      : ""

Bun.serve({
  port: 9634,
  hostname: "127.0.0.1",
  async fetch(request) {
    if (request.url.endsWith("/models"))
      return Response.json({ object: "list", data: ["demo", "pro"].map((id) => ({ id, object: "model" })) })
    if (!request.url.endsWith("/chat/completions")) return new Response("{}", { status: 404 })
    const body: { messages: Message[]; tools?: unknown[] } = await request.json()
    const typed = (message: Message) => message.role === "user" && !text(message.content).startsWith("<system")
    const last = body.messages.findLastIndex(typed)
    const said = last < 0 ? "" : text(body.messages[last]!.content)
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
          await Bun.sleep(body.tools ? 600 : 100)
          for (const piece of reply.match(/[\s\S]{1,2}/gu) ?? []) {
            send(chunk({ role: "assistant", content: piece }))
            await Bun.sleep(25)
          }
          if (call)
            send(
              chunk({
                tool_calls: [
                  { index: 0, id: `call_${Date.now()}`, type: "function", function: { name: call[0], arguments: JSON.stringify(call[1]) } },
                ],
              }),
            )
          send(chunk({}, call ? "tool_calls" : "stop"))
          send("data: [DONE]\n\n")
          controller.close()
        },
      }),
      { headers: { "content-type": "text/event-stream" } },
    )
  },
})
