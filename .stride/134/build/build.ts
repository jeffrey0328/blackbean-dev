// Builds ../prototype/index.html from template.html, the GitHub release notes and the images.
// Usage: bun .stride/134/build/build.ts
import { $ } from "bun"
import path from "node:path"
import { createRequire } from "node:module"

const repo = "jeffrey0328/blackbean-dev"
const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")

const list: { tagName: string }[] = await $`gh release list --repo ${repo} --limit 8 --json tagName`.json()
const releases: { tagName: string; publishedAt: string; body: string }[] = await Promise.all(
  list.map((item) => $`gh release view ${item.tagName} --repo ${repo} --json tagName,publishedAt,body`.json()),
)

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
const inline = (text: string) => escape(text).replace(/`([^`]+)`/g, "<code>$1</code>")

function notes(body: string) {
  const html: string[] = []
  let open = false
  for (const line of body.split(/\r?\n/).map((item) => item.trimEnd()).filter(Boolean)) {
    const item = line.startsWith("- ")
    if (!item && !line.startsWith("## ")) throw new Error(`Unsupported release note line: ${line}`)
    if (item && !open) html.push("<ul>")
    if (!item && open) html.push("</ul>")
    open = item
    html.push(item ? `<li>${inline(line.slice(2))}</li>` : `<h3>${inline(line.slice(3))}</h3>`)
  }
  if (open) html.push("</ul>")
  return html.join("")
}

const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" })
const items = releases.map((item) => {
  const date = day.format(new Date(item.publishedAt))
  return `<li><div><h2>${item.tagName.slice(1)}</h2><time datetime="${date}">${date}</time></div><div class="notes">${notes(item.body)}</div></li>`
})

const browser = await chromium.launch({ channel: "msedge" })
const page = await browser.newPage()
async function shrink(file: string, width: number, type: string) {
  const source = `data:image/png;base64,${Buffer.from(await Bun.file(path.join(root, file)).arrayBuffer()).toString("base64")}`
  return await page.evaluate(
    async (input: { source: string; width: number; type: string }) => {
      const image = new Image()
      image.src = input.source
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = Math.min(input.width, image.naturalWidth)
      canvas.height = Math.round((image.naturalHeight * canvas.width) / image.naturalWidth)
      const context = canvas.getContext("2d")!
      context.imageSmoothingQuality = "high"
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL(input.type, 0.92)
    },
    { source, width, type },
  )
}
async function video(name: string) {
  return `data:video/mp4;base64,${Buffer.from(await Bun.file(path.join(import.meta.dir, `../media/${name}.mp4`)).arrayBuffer()).toString("base64")}`
}
// The download page's parts for each client, in the order shown. Demos are recorded by clips-desktop.ts and
// clips-phone.ts.
type Part = { tone: string; title: string; lead: string; demos: [key: string, title: string, text: string][]; }
const parts: Record<"desktop" | "phone", Part[]> = {
  desktop: [
    {
      tone: "chat",
      title: "对话",
      lead: "提一句要求，看着它做完；需要你的时候，它会停下来问。",
      demos: [
        ["conversation", "新建对话，让它改代码", "提一句要求，它读文件、改好，右侧查看改动。"],
        ["cards", "拿不准先问你，动手先请你批准", "用卡片让你选，运行命令前等你点头。"],
        ["secret", "密码打码输入", "需要密码时弹出打码输入框，内容不进聊天记录。"],
        ["subagent", "派子代理去查", "主对话不用等，查完自动回报。"],
        ["quote", "引用一句话，加上评论", "选中回复里的一句，写上意见，让它照着做。"],
        ["switch", "切换设备，接着看另一台的对话", "点左上角的名字就能换设备，项目和对话跟着换，切回来还在原处。"],
      ],
    },
    {
      tone: "model",
      title: "提供商",
      lead: "一个服务可以挂多条连接，每个模型按自己的参数来。",
      demos: [["provider", "再添一条备用连接", "获取模型后参数自动带出，每个模型可以单独调整，点一下换一条连接。"]],
    },
    {
      tone: "extension",
      title: "拓展能力",
      lead: "加上自己的面板和内容，装上就用。",
      demos: [
        ["extension", "装拓展不用重启", "装上以后，右侧马上多出新面板。"],
        ["mention", "拓展进 @ 列表", "拓展可以把自己的内容放进 @ 列表，随手带进对话。"],
        ["card", "拓展在输入框里放卡片", "点一下，工单就成了输入框里的一张卡片。"],
      ],
    },
  ],
  phone: [
    {
      tone: "model",
      title: "设备管理",
      lead: "扫一次码连上电脑，配了多台，点一下就换。",
      demos: [
        ["connect", "连接电脑", "用应用里的扫码框扫电脑上的二维码，电脑确认后就连上了。"],
        ["devices", "切换设备", "点顶部的名字换一台设备，对话列表跟着换。"],
      ],
    },
    {
      tone: "chat",
      title: "对话",
      lead: "人不在电脑前，事情照样往下走。",
      demos: [
        ["conversation", "新建对话，发一条消息", "点右下角的加号开新对话，发出去，活在电脑上干。"],
        ["cards", "提问卡和权限卡", "它拿不准会问你，运行命令前请你批准，手机上点一下就行。"],
        ["secret", "密码打码输入", "手机上填密码，同样不进聊天记录。"],
      ],
    },
  ],
}
// Each poster is its video's first frame. The video itself is attached by the page shortly before it is seen.
async function sections(client: keyof typeof parts, width: number, height: number) {
  const out: string[] = []
  for (const part of parts[client]) {
    const stories: string[] = []
    for (const [key, title, text] of part.demos) {
      const poster = await shrink(`.stride/134/media/${client}-${key}.png`, width, "image/webp")
      const full = client === "desktop" ? '<button type="button" data-full>全屏</button>' : ""
      stories.push(
        `<article class="story"><h3>${title}</h3><p>${text}</p>` +
          `<figure class="stage ${client}"><video muted loop playsinline preload="none" width="${width}" height="${height}" poster="${poster}" data-src="${await video(`${client}-${key}`)}" aria-label="${title}的操作演示"></video>` +
          `<div class="controls"><button type="button" data-play>暂停</button>${full}</div></figure></article>`,
      )
    }
    out.push(
      `<section class="part ${part.tone}" id="${client}-${part.tone}"><div class="wrap"><h2 tabindex="-1">${part.title}</h2><p>${part.lead}</p>` +
        `<div class="stories">${stories.join("\n")}</div></div></section>`,
    )
  }
  // Phone demos are narrow enough to stand side by side.
  if (client === "phone") return `<div class="split"><div class="columns">${out.join("\n")}</div></div>`
  return out.join("\n")
}
const values: Record<string, string> = {
  ICON: await shrink("packages/desktop/icons/prod/icon.png", 192, "image/webp"),
  ICON_SMALL: await shrink("packages/desktop/icons/prod/icon.png", 64, "image/png"),
  DESKTOP_STORIES: await sections("desktop", 1320, 914),
  PHONE_STORIES: await sections("phone", 540, 1168),
  COUNT: String(releases.length),
  RELEASES: items.join("\n"),
}
await browser.close()

const template = await Bun.file(path.join(import.meta.dir, "template.html")).text()
const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key])
await Bun.write(path.join(import.meta.dir, "../prototype/index.html"), html)
await Bun.write(path.join(import.meta.dir, "releases.json"), JSON.stringify(releases, null, 2))
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, ${releases.map((item) => item.tagName).join(" ")}`)
