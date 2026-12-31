// Records the switch between the two clients and the page motion. Usage: bun .stride/134/build/record.ts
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
await say(page, "打开下载页，默认显示 Windows")
await sleep(2500)
await say(page, "切换到安卓：介绍、截图和下载按钮一起换")
await press(page, page.locator("#tab-android"))
await sleep(2000)
await say(page, "切回 Windows")
await press(page, page.locator("#tab-windows"))
await sleep(2000)
await say(page, "进入安装与配对")
await press(page, page.locator('.nav a[href="#/install"]'))
await sleep(2000)
await say(page, "从安装步骤回到安卓版的下载")
await press(page, page.locator('#android a[href="#/android"]'))
await sleep(3000)

const video = page.video()
await context.close()
await video.saveAs(path.join(import.meta.dir, "../demo.webm"))
await browser.close()
await rm(videos, { recursive: true, force: true })
