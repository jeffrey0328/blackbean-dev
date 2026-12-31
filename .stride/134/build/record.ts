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
await page.mouse.move(640, 500)

const show = (selector: string, block: ScrollLogicalPosition = "center") =>
  page.locator(selector).first().evaluate((node: Element, block: ScrollLogicalPosition) => node.scrollIntoView({ behavior: "smooth", block }), block)

await say(page, "顶部“产品”下拉里是 Agent，下面选电脑版或安卓版")
await press(page, page.locator("[aria-controls=products]"))
await sleep(1500)
await press(page, page.locator('#products a[href="#/windows"]'))
await say(page, "下载按钮收在首屏，往下是三个标题")
await sleep(2600)
await show("#desktop-chat video")
await say(page, "往下滑，一个演示接一个演示")
await sleep(6000)
await show("#desktop-chat .story:nth-child(6) video")
await say(page, "从这台电脑切到另一台的对话")
await sleep(7000)
await show("#desktop-model", "start")
await say(page, "提供商")
await sleep(1800)
await show("#desktop-model video")
await sleep(11000)
await show("#desktop-extension video")
await say(page, "拓展能力")
await sleep(5000)
await page.evaluate(() => scrollTo({ top: 0, behavior: "smooth" }))
await sleep(1500)
await say(page, "从下拉里换到安卓版")
await press(page, page.locator("[aria-controls=products]"))
await sleep(900)
await press(page, page.locator('#products a[href="#/android"]'))
await sleep(1200)
await show("#phone-model video")
await sleep(7000)

const video = page.video()
await context.close()
await video.saveAs(path.join(import.meta.dir, "../demo.webm"))
await browser.close()
await rm(videos, { recursive: true, force: true })
