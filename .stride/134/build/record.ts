// Records picking features on the page, for review. Usage: bun .stride/134/build/record.ts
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
await page.mouse.wheel(0, 470)
await say(page, "电脑版：左边点一个功能，右边播放它的实际操作")
await sleep(3500)
const pick = (client: string, name: string) => page.locator(`#panel-${client} .features button`, { hasText: name })
for (const name of ["打码输密码", "拓展自定义卡片"]) {
  await say(page, name)
  await press(page, pick("windows", name))
  await sleep(6000)
}
await page.mouse.wheel(0, -470)
await say(page, "切到安卓")
await sleep(600)
await press(page, page.locator("#tab-android"))
await page.mouse.wheel(0, 470)
await say(page, "安卓版：连接电脑")
await sleep(9000)
await say(page, "提问与权限")
await press(page, pick("android", "提问与权限"))
await sleep(7000)

const video = page.video()
await context.close()
await video.saveAs(path.join(import.meta.dir, "../demo.webm"))
await browser.close()
await rm(videos, { recursive: true, force: true })
