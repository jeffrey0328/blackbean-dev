// A scripted local model: no network, no account, the same replies and usage on every take. It also serves the one web
// page the conversation links to.
type Message = { role: string; content: unknown }
type Call = [tool: string, input: object]
type Script = { when: string; title: string; calls?: Call[]; reply: string }

const project = process.argv[2]!.replaceAll("\\", "/")
const notes = "http://127.0.0.1:9634/notes"

const scripts: Script[] = [
  {
    when: "整理发布清单",
    title: "安排本周发布",
    calls: [
      ["read", { path: `${project}/说明.md` }],
      ["read", { path: `${project}/清单.md` }],
    ],
    reply: `清单整理好了：改版本号、写发布说明、装一遍安装包。往期说明在这里：${notes}`,
  },
  { when: "写一段发布说明", title: "安排本周发布", reply: "这一版首页多了下载按钮，打开更快。" },
  { when: "检查一下安装步骤", title: "检查安装说明", reply: "安装步骤看过了：下载安装包，双击安装，打开后登录即可。" },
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
    if (request.url.endsWith("/notes"))
      return new Response("<title>往期发布说明</title><h1>往期发布说明</h1><p>上一版：修复了几个显示问题。</p>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    if (request.url.endsWith("/help"))
      return new Response("<title>使用帮助</title><h1>使用帮助</h1><p>安装、登录和常见问题。</p>", {
        headers: { "content-type": "text/html; charset=utf-8" },
      })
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
    const prompt = 1200 + body.messages.length * 350
    const completion = 40 + reply.length * 2

    const chunk = (delta: object, finish: string | null = null, usage?: object) =>
      `data: ${JSON.stringify({ id: "demo", object: "chat.completion.chunk", created: 0, model: "demo", choices: [{ index: 0, delta, finish_reason: finish }], ...(usage ? { usage } : {}) })}\n\n`
    return new Response(
      new ReadableStream({
        async start(controller) {
          const send = (value: string) => controller.enqueue(new TextEncoder().encode(value))
          await Bun.sleep(body.tools ? 500 : 100)
          for (const piece of reply.match(/[\s\S]{1,2}/gu) ?? []) {
            send(chunk({ role: "assistant", content: piece }))
            await Bun.sleep(60)
          }
          if (call) {
            const head = { index: 0, id: `call_${Date.now()}`, type: "function" }
            send(chunk({ tool_calls: [{ ...head, function: { name: call[0], arguments: "" } }] }))
            // Arguments arrive in pieces, so a tool step has a believable output rate.
            for (const piece of JSON.stringify(call[1]).match(/[\s\S]{1,8}/gu) ?? []) {
              await Bun.sleep(40)
              send(chunk({ tool_calls: [{ index: 0, function: { arguments: piece } }] }))
            }
          }
          send(
            chunk({}, call ? "tool_calls" : "stop", {
              prompt_tokens: prompt,
              completion_tokens: completion,
              total_tokens: prompt + completion,
              prompt_tokens_details: { cached_tokens: Math.floor(prompt * 0.6) },
            }),
          )
          send("data: [DONE]\n\n")
          controller.close()
        },
      }),
      { headers: { "content-type": "text/event-stream" } },
    )
  },
})
