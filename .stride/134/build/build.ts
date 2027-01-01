// Builds ../prototype/index.html from template.html, the GitHub release notes and the images.
// With --site <dir>, builds the public site into that folder instead: media and the Android package as files, real download links, no prototype script.
// Usage: bun .stride/134/build/build.ts [--site <dir>]
import { $ } from "bun"
import { createHash } from "node:crypto"
import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { createRequire } from "node:module"

const siteFlag = process.argv.indexOf("--site")
if (siteFlag !== -1 && !process.argv[siteFlag + 1]) throw new Error("--site needs a folder")
const site = siteFlag === -1 ? undefined : path.resolve(process.argv[siteFlag + 1])
if (site) await rm(site, { recursive: true, force: true })

const repo = "jeffrey0328/blackbean-dev"
const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")

const list: { tagName: string }[] = await $`gh release list --repo ${repo} --limit 8 --json tagName`.json()
const releases: { tagName: string; publishedAt: string; body: string }[] = await Promise.all(
  list.map((item) => $`gh release view ${item.tagName} --repo ${repo} --json tagName,publishedAt,body`.json()),
)
const version = releases[0].tagName.slice(1)
const androidVersion = "1.3.0"
const androidSource = path.join(root, `.stride/133/BlackBean-${androidVersion}-android.apk`)
const androidKilobytes = Math.round(Bun.file(androidSource).size / 1000)
// The site's static version line names the shipped desktop build and its installer size, before the page script runs.
let desktopMegabytes = 323
if (site) {
  const release: { assets: { name: string; size: number }[] } =
    await $`gh release view v${version} --repo ${repo} --json assets`.json()
  const installer = release.assets.find((asset) => asset.name === `blackbean-${version}.exe`)
  if (!installer) throw new Error(`Release v${version} has no blackbean-${version}.exe to size the desktop version line`)
  desktopMegabytes = Math.round(installer.size / 1048576)
}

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
// In the prototype a file is inlined as a data URL; in the site it is written under media/ with a content hash in its name.
async function emit(name: string, extension: string, bytes: Uint8Array, type: string) {
  if (!site) return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 8)
  const file = `media/${name}-${hash}.${extension}`
  await Bun.write(path.join(site, file), bytes)
  return file
}
// The download page's parts for each client, in the order shown. Demos are recorded by clips-desktop.ts and
// clips-phone.ts. A lead or demo text is shown only when it is given.
type Part = { tone: string; title: string; lead?: string; demos: [key: string, title: string, text?: string][] }
const parts: Record<"desktop" | "phone", Part[]> = {
  desktop: [
    {
      tone: "chat",
      title: "对话",
      demos: [
        ["conversation", "新建对话，让它改代码"],
        ["cards", "拿不准先问你，动手先请你批准"],
        ["secret", "密码打码输入"],
        ["subagent", "派子代理去查", "另开一个帮手去做，主对话不用等。"],
        ["quote", "引用一句话，加上评论"],
        ["switch", "切换设备，接着看另一台的对话"],
      ],
    },
    {
      tone: "model",
      title: "提供商",
      lead: "接自己的模型服务：一家可以存多条连接，每个模型单独设置。",
      demos: [["provider", "再添一条备用连接"]],
    },
    {
      tone: "extension",
      title: "拓展能力",
      demos: [
        ["extension", "装拓展不用重启"],
        ["mention", "拓展进 @ 列表", "在输入框打 @，能直接选到拓展带来的内容。"],
        ["card", "拓展在输入框里放卡片"],
      ],
    },
  ],
  phone: [
    {
      tone: "model",
      title: "设备管理",
      demos: [
        ["connect", "扫码连接电脑"],
        ["devices", "切换设备"],
      ],
    },
    {
      tone: "chat",
      title: "对话",
      demos: [
        ["conversation", "新建对话，发一条消息"],
        ["cards", "拿不准先问你，动手先请你批准"],
        ["secret", "密码打码输入"],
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
      const posterData = await shrink(`.stride/134/media/${client}-${key}.png`, width, "image/webp")
      const poster = await emit(`${client}-${key}`, "webp", Buffer.from(posterData.split(",")[1], "base64"), "image/webp")
      const video = await emit(`${client}-${key}`, "mp4", new Uint8Array(await Bun.file(path.join(import.meta.dir, `../media/${client}-${key}.mp4`)).arrayBuffer()), "video/mp4")
      const full = client === "desktop" ? '<button type="button" data-full>全屏</button>' : ""
      stories.push(
        `<article class="story"><h3>${title}</h3>${text ? `<p>${text}</p>` : ""}` +
          `<figure class="stage ${client}"><video muted loop playsinline preload="none" width="${width}" height="${height}" poster="${poster}" data-src="${video}" aria-label="${title}的操作演示"></video>` +
          `<div class="controls"><button type="button" data-play>暂停</button>${full}</div></figure></article>`,
      )
    }
    out.push(
      `<section class="part ${part.tone}" id="${client}-${part.tone}"><div class="wrap"><h2 tabindex="-1">${part.title}</h2>${part.lead ? `<p>${part.lead}</p>` : ""}` +
        `<div class="stories">${stories.join("\n")}</div></div></section>`,
    )
  }
  return out.join("\n")
}
const values: Record<string, string> = {
  ICON: await shrink("packages/desktop/icons/prod/icon.png", 192, "image/webp"),
  ICON_SMALL: await shrink("packages/desktop/icons/prod/icon.png", 64, "image/png"),
  DESKTOP_STORIES: await sections("desktop", 1320, 914),
  PHONE_STORIES: await sections("phone", 540, 1168),
  ANDROID_KB: String(androidKilobytes),
  DESKTOP_VERSION: site ? version : "1.3.0",
  DESKTOP_MB: site ? String(desktopMegabytes) : "323",
  RELEASES: items.join("\n"),
}
await browser.close()

// The site drops the prototype-only toast and script, and points the download buttons at the real files.
function sitePage(page: string) {
  return page
    .replace(/<!--proto-->[\s\S]*?<!--\/proto-->/g, "")
    .replace(/\/\*proto\*\/[\s\S]*?\/\*\/proto\*\//g, "")
    .replace(/\/\*\/?site\*\//g, "")
    .replace(/<button class="button" type="button" data-download="电脑版[^"]*">([^<]*)<\/button>/g, `<a class="button" href="/download/blackbean-${version}.exe" data-desktop-link>$1</a>`)
    .replace(/<button class="button" type="button" data-download="安卓版[^"]*">([^<]*)<\/button>/g, `<a class="button" href="/download/BlackBean-${androidVersion}-android.apk" download>$1</a>`)
}

const template = await Bun.file(path.join(import.meta.dir, "template.html")).text()
const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key])
if (site) {
  await mkdir(path.join(site, "download"), { recursive: true })
  await Bun.write(path.join(site, "index.html"), sitePage(html))
  await Bun.write(path.join(site, "download", `BlackBean-${androidVersion}-android.apk`), Bun.file(androidSource))
  console.log(`site ${site}: index.html ${(html.length / 1024).toFixed(0)} KB, desktop ${version}, android ${androidKilobytes} KB`)
} else {
  await Bun.write(path.join(import.meta.dir, "../prototype/index.html"), html.replace(/\/\*site\*\/[\s\S]*?\/\*\/site\*\//g, ""))
  await Bun.write(path.join(import.meta.dir, "releases.json"), JSON.stringify(releases, null, 2))
  console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, ${releases.map((item) => item.tagName).join(" ")}`)
}
