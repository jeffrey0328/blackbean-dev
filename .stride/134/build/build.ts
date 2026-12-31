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
// The clips each client offers, in the order listed; recorded by clips-desktop.ts and clips-phone.ts.
const features = {
  desktop: [
    ["devices", "切换电脑", "在左上角换一台电脑，项目和对话跟着换"],
    ["secret", "打码输密码", "需要密码时弹出打码输入框，内容不进聊天记录"],
    ["cards", "提问与权限卡", "拿不准就用卡片问你，运行命令前先请你批准"],
    ["subagent", "子代理", "派子代理去查，主对话不用等，查完自动回报"],
    ["quote", "引用评论", "选中回复里的一句，加上评论，让它照着做"],
    ["automation", "定时自动化", "说一句就建好定时任务，也能随时立即运行"],
    ["provider", "添加模型服务", "添加自己的模型服务，自动获取模型列表"],
    ["extension", "拓展免重启", "装上拓展不用重启，右侧马上多出新面板"],
    ["mention", "拓展进 @ 列表", "拓展可以把自己的内容放进 @ 列表"],
    ["card", "拓展自定义卡片", "拓展可以在输入框里放自己的卡片"],
  ],
  phone: [
    ["connect", "连接电脑", "扫电脑上的二维码，电脑确认后就连上了"],
    ["conversation", "新建对话", "在手机上开新对话，活在电脑上干"],
    ["cards", "提问与权限", "手机上就能回答问题、批准命令"],
    ["secret", "打码输密码", "手机上填密码，同样不进聊天记录"],
    ["devices", "切换电脑", "配了多台电脑，点顶部名字就能换"],
  ],
}
// Each poster is its video's first frame.
async function choices(client: keyof typeof features, width: number) {
  const buttons: string[] = []
  for (const [key, name, caption] of features[client]) {
    const poster = await shrink(`.stride/134/media/${client}-${key}.png`, width, "image/webp")
    buttons.push(
      `<button type="button" aria-pressed="false" data-caption="${caption}" data-poster="${poster}" data-video="${await video(`${client}-${key}`)}">${name}</button>`,
    )
  }
  return buttons.join("\n")
}
const values: Record<string, string> = {
  ICON: await shrink("packages/desktop/icons/prod/icon.png", 192, "image/webp"),
  ICON_SMALL: await shrink("packages/desktop/icons/prod/icon.png", 64, "image/png"),
  DESKTOP_FEATURES: await choices("desktop", 1320),
  PHONE_FEATURES: await choices("phone", 540),
  COUNT: String(releases.length),
  RELEASES: items.join("\n"),
}
await browser.close()

const template = await Bun.file(path.join(import.meta.dir, "template.html")).text()
const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key])
await Bun.write(path.join(import.meta.dir, "../prototype/index.html"), html)
await Bun.write(path.join(import.meta.dir, "releases.json"), JSON.stringify(releases, null, 2))
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, ${releases.map((item) => item.tagName).join(" ")}`)
