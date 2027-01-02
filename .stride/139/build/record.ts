// Drives both changed flows in the demo app. With a window handle it records; without one it only rehearses.
// Usage: bun .stride/139/build/record.ts <out dir> [window handle]
import path from "node:path"
import { mkdir } from "node:fs/promises"
import { createRequire } from "node:module"
import os from "node:os"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const { installOverlay, say, press, type, sleep } = await import(
  Bun.pathToFileURL(path.join(os.homedir(), ".blackbean/skills/jeffrey-agent-toolbox-skill/scripts/demo_overlay.mjs")).href
)
const [out, handle] = process.argv.slice(2)
const browser = await chromium.connectOverCDP("http://127.0.0.1:9633", { noDefaults: true })
const page = browser
  .contexts()
  .flatMap((context: any) => context.pages())
  .find((item: any) => !item.url().startsWith("devtools://"))
page.setDefaultTimeout(20_000)
// The seeded conversation can be created between the first load of the lists and the event stream.
await page.reload()
await page.getByText("安排本周发布", { exact: true }).first().waitFor()
await sleep(1500)
await mkdir(path.resolve(out!), { recursive: true })
await installOverlay(page)
// Keeps the caption off the conversation's title.
await page.evaluate(() => (document.getElementById("demo-caption")!.style.left = "68%"))
await page.mouse.move(700, 420)

const started = Date.now()
const recorder = handle
  ? Bun.spawn(
      [process.env.FFMPEG!, "-hide_banner", "-loglevel", "error", "-y", "-filter_complex",
        `gfxcapture=hwnd=${handle}:capture_cursor=0:max_framerate=30:width=-2:height=-2,hwdownload,format=bgra,fps=30`,
        "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p", "-t", "150",
        path.resolve(out!, "raw.mp4")],
      { stdin: "pipe", stdout: "inherit", stderr: "inherit" },
    )
  : undefined
if (recorder) await sleep(1500)

const mark = async (name: string) => {
  console.log(`T+${((Date.now() - started) / 1000).toFixed(1)} ${name}`)
  await page.screenshot({ path: path.resolve(out!, `${name}.png`) })
}
const dock = page.locator('[data-component="session-question-dock"]')
const send = async (words: string) => {
  await press(page, page.locator('[data-component="composer-editor"]').last(), { settle: 300 })
  await type(page, words, { delay: 70 })
  await page.keyboard.press("Enter")
}

const failure = await (async () => {
  await say(page, "打开一个对话")
  await press(page, page.getByText("安排本周发布", { exact: true }).first())

  await say(page, "让 AI 定发布计划，它要先给你看说明再弹卡片")
  await send("帮我定一下发布计划")
  await dock.waitFor()
  await sleep(800)
  await say(page, "卡片上方的对话里，说明原文完整显示")
  await sleep(5000)
  await mark("1-card-with-message")
  await say(page, "回答卡片")
  await press(page, dock.getByRole("option", { name: /对，照这样做/ }))
  await press(page, dock.locator('[data-slot="windows-question-advance"]'))
  await say(page, "回答之后，说明还在")
  await sleep(3500)
  await mark("2-answered")

  await say(page, "再问一次，这回跳过")
  await send("发布后通知谁")
  await dock.waitFor()
  await sleep(3000)
  await mark("3-second-card")
  await press(page, dock.locator('[data-slot="question-footer"] > button').first())
  await say(page, "跳过之后，说明也还在")
  await sleep(3500)
  await mark("4-skipped")

  await say(page, "让 AI 在另一个项目里新开对话，指定模型和思考强度")
  await send("在发布工具项目里新开一个对话，用示例推理模型、高强度检查安装说明")
  const row = page.getByText("检查安装说明", { exact: true }).first()
  await row.waitFor()
  await sleep(3500)
  await say(page, "新对话出现在「发布工具」项目下")
  await sleep(3000)
  await mark("5-created")
  await press(page, row)
  await say(page, "它用的是指定的模型和思考强度")
  await sleep(4500)
  await mark("6-new-conversation")
})().then(
  () => undefined,
  (error: Error) => error,
)
if (failure) await mark("failed")
if (recorder) {
  await sleep(1000)
  recorder.stdin.write("q\n")
  recorder.stdin.flush()
  await recorder.exited
}
console.log(failure ? `FAILED ${failure.message.slice(0, 600)}` : "done")
await browser.close()
process.exit(failure ? 1 : 0)
