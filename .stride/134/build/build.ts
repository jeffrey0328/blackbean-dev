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
const values: Record<string, string> = {
  ICON: await shrink("packages/desktop/icons/prod/icon.png", 192, "image/webp"),
  ICON_SMALL: await shrink("packages/desktop/icons/prod/icon.png", 64, "image/png"),
  // Recorded by desktop-drive.ts and phone-demo.ts; each poster is its video's first frame.
  PHONE: await shrink(".stride/134/media/phone.png", 390, "image/webp"),
  DESKTOP: await shrink(".stride/134/media/desktop.png", 1100, "image/webp"),
  PHONE_VIDEO: await video("phone"),
  DESKTOP_VIDEO: await video("desktop"),
  COUNT: String(releases.length),
  RELEASES: items.join("\n"),
}
await browser.close()

const template = await Bun.file(path.join(import.meta.dir, "template.html")).text()
const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key])
await Bun.write(path.join(import.meta.dir, "../prototype/index.html"), html)
await Bun.write(path.join(import.meta.dir, "releases.json"), JSON.stringify(releases, null, 2))
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB, ${releases.map((item) => item.tagName).join(" ")}`)
