// Drives the changed flows in the demo app. With a window handle it records; without one it only rehearses.
// Usage: bun .stride/140/build/record.ts <out dir> [window handle]
import path from "node:path"
import { mkdir } from "node:fs/promises"
import { createRequire } from "node:module"
import os from "node:os"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const { installOverlay, say, press, sleep } = await import(
  Bun.pathToFileURL(path.join(os.homedir(), ".blackbean/skills/jeffrey-agent-toolbox-skill/scripts/demo_overlay.mjs")).href
)
const [out, handle] = process.argv.slice(2)
const browser = await chromium.connectOverCDP("http://127.0.0.1:9633", { noDefaults: true })
const page = browser
  .contexts()
  .flatMap((context: any) => context.pages())
  .find((item: any) => item.url().startsWith("oc://renderer"))
page.setDefaultTimeout(20_000)
// The seeded conversations can be created between the first load of the lists and the event stream.
await page.reload()
await page.getByText("安排本周发布", { exact: true }).first().waitFor()
await sleep(1500)
await mkdir(path.resolve(out!), { recursive: true })
await installOverlay(page)
// Keeps the caption off the conversation's title and the panel's tabs.
await page.evaluate(() => {
  const caption = document.getElementById("demo-caption")!
  caption.style.left = "50%"
  caption.style.top = "auto"
  caption.style.bottom = "10px"
})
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
const chooser = page.locator(".workspace-chooser")
const choice = (name: string) => chooser.getByRole("button", { name, exact: true })
const sidebar = (name: string) => page.locator(".conversation-sidebar button.conversation-action", { hasText: name })

const failure = await (async () => {
  await say(page, "打开一个对话")
  await press(page, page.getByText("安排本周发布", { exact: true }).first())

  await say(page, "打开右侧面板：会话统计是应用自带的，和文件、网页并列")
  await press(page, page.locator('[data-slot="session-workspace-toggle"] button').first())
  await choice("会话统计").waitFor()
  await sleep(2500)
  await mark("1-panel-new-page")

  await say(page, "会话统计：发了两条消息，就是两张卡片")
  await press(page, choice("会话统计"))
  await page.locator(".oc-stats-round").first().waitFor()
  await sleep(4000)
  await mark("2-per-message")

  await say(page, "可以按提供商汇总")
  await press(page, page.locator("select.oc-stats-view"), { settle: 300 })
  await page.keyboard.press("Escape")
  await page.locator("select.oc-stats-view").selectOption("provider")
  await sleep(3500)
  await mark("3-panel-by-provider")

  await say(page, "点“+”号，打开的是同一种新页面")
  await press(page, page.locator('[data-pane-strip="side"] .sticky button').first())
  await choice("网页").waitFor()
  await sleep(3500)
  await mark("4-plus-new-page")

  await say(page, "打开“网页”：本次对话的链接在空白页上")
  await press(page, choice("网页"))
  const link = page.getByRole("button", { name: /127\.0\.0\.1:9634|往期发布说明/ }).last()
  await link.waitFor()
  await sleep(3500)
  await mark("5-blank-web")
  await say(page, "点一下就打开")
  await press(page, link)
  await sleep(4000)
  await mark("6-link-open")

  await say(page, "左侧栏直接就是“对话统计”")
  await press(page, sidebar("对话统计"))
  await page.locator(".oc-stats-table").waitFor()
  await sleep(4000)
  await say(page, "对话显示名字，不再是编号")
  await sleep(2500)
  await mark("7-page-conversations")

  await say(page, "整页也能按提供商汇总")
  await press(page, page.locator("button.oc-stats-segment-option", { hasText: "按提供商汇总" }))
  await sleep(4000)
  await mark("8-page-providers")

  await say(page, "“拓展”菜单里不再有它")
  await press(page, sidebar("拓展"))
  await sleep(3500)
  await mark("9-extensions-menu")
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
