// Records a walk through the site for review. Usage: bun .stride/134/build/record.ts
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"
import { rm } from "node:fs/promises"
import { homedir } from "node:os"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const { installOverlay, say, press, sleep } = await import(
  pathToFileURL(path.join(homedir(), ".blackbean/skills/jeffrey-agent-toolbox-skill/scripts/demo_overlay.mjs")).href
)
const videos = path.join(import.meta.dir, "../video-tmp")
const size = { width: 1280, height: 800 }

const browser = await chromium.launch({ channel: "msedge" })
const context = await browser.newContext({ viewport: size, colorScheme: "light", recordVideo: { dir: videos, size } })
const page = await context.newPage()
await page.goto(pathToFileURL(path.join(import.meta.dir, "../prototype/index.html")).href)
await installOverlay(page)
// The caption sits at the bottom so it never covers the progress bar names under the header.
await page.evaluate(() => {
  const caption = document.getElementById("demo-caption")!
  caption.style.top = "auto"
  caption.style.bottom = "24px"
})
await page.mouse.move(640, 500)

const show = (selector: string, block: ScrollLogicalPosition = "center") =>
  page.locator(selector).first().evaluate((node: Element, block: ScrollLogicalPosition) => node.scrollIntoView({ behavior: "smooth", block }), block)
const bar = (name: string) => page.locator(".progress button", { hasText: name })

await say(page, "整页一个渐变，顶部进度条显示看到了哪一段")
await sleep(3000)
await show("#desktop-chat", "start")
await sleep(3000)
await show("#desktop-chat .story:nth-child(3) video")
await sleep(3000)
await say(page, "点“提供商”，直接跳过去")
await press(page, bar("提供商"))
await sleep(3000)
await say(page, "点“拓展能力”")
await press(page, bar("拓展能力"))
await sleep(3000)
await say(page, "顶部“产品”下拉，点 Agent，再选安卓")
await press(page, page.locator("[aria-controls=products]"))
await sleep(900)
await press(page, page.locator("#products > li > button"))
await sleep(900)
await press(page, page.locator('#products a[href="#/android"]'))
await say(page, "安卓版进度条变成两段")
await sleep(2500)
await show("#phone-model", "start")
await sleep(3000)
await press(page, bar("对话"))
await sleep(4000)

const video = page.video()
await context.close()
await video.saveAs(path.join(import.meta.dir, "../demo.webm"))
await browser.close()
await rm(videos, { recursive: true, force: true })
