// A scripted local model for the site's demos: no network, no account, the same replies on every take.
type Message = { role: string; content: unknown }

const text = (content: unknown) =>
  typeof content === "string" ? content : Array.isArray(content) ? content.map((part: { text?: string }) => part.text ?? "").join("") : ""

export function serveModel(port: number, project: string) {
  const page = `${project.replaceAll("\\", "/")}/index.html`
  // Each request the user can type, as the tool calls it takes and the closing reply.
  const scripts = [
    {
      when: "立即下载",
      calls: [["edit", { path: page, oldString: ">下载</a>", newString: ">立即下载</a>" }]],
      reply: "改好了，按钮上现在写的是“立即下载”。",
    },
    {
      when: "下载按钮",
      calls: [
        ["read", { path: page }],
        ["edit", { path: page, oldString: "</p>", newString: '</p>\n    <a class="button" href="#download">下载</a>' }],
      ],
      reply: "加好了。首页介绍文字下面多了一个“下载”按钮，改动可以在右侧查看。",
    },
  ] as const

  return Bun.serve({
    port,
    hostname: "127.0.0.1",
    async fetch(request) {
      if (!request.url.endsWith("/chat/completions")) return new Response("{}", { status: 404 })
      const body: { messages: Message[]; tools?: unknown[] } = await request.json()
      const last = body.messages.findLastIndex((message) => message.role === "user")
      const script = scripts.find((item) => text(body.messages[last]?.content).includes(item.when))
      // A request without tools is the app asking for a conversation title.
      const step = body.messages.slice(last + 1).filter((message) => message.role === "tool").length
      const call = body.tools ? script?.calls[step] : undefined
      const reply = body.tools ? (call ? "" : (script?.reply ?? "好的。")) : "首页加下载按钮"

      const chunk = (delta: object, finish: string | null = null) =>
        `data: ${JSON.stringify({ id: "demo", object: "chat.completion.chunk", created: 0, model: "demo", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`
      return new Response(
        new ReadableStream({
          async start(controller) {
            const send = (value: string) => controller.enqueue(new TextEncoder().encode(value))
            await Bun.sleep(700)
            for (const piece of reply.match(/.{1,3}/gsu) ?? []) {
              send(chunk({ role: "assistant", content: piece }))
              await Bun.sleep(60)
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
