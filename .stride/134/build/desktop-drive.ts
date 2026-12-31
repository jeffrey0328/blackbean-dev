// Plays the desktop demo in the running app while its window is recorded.
// Usage: bun desktop-drive.ts <window handle> <window process id> <out.mp4>, with FFMPEG set for the recorder.
import path from "node:path"
import { createRequire } from "node:module"
import { homedir } from "node:os"
import { pathToFileURL } from "node:url"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const { installOverlay, press, type, sleep } = await import(
  pathToFileURL(path.join(homedir(), ".blackbean/skills/jeffrey-agent-toolbox-skill/scripts/demo_overlay.mjs")).href
)
const browser = await chromium.connectOverCDP("http://127.0.0.1:9533", { noDefaults: true })
const page = browser.contexts().flatMap((context: { pages(): unknown[] }) => context.pages())[0]
page.setDefaultTimeout(30_000)
await installOverlay(page)
await page.evaluate(() => document.getElementById("demo-caption")?.remove())
await page.mouse.move(700, 420)
// Window capture only delivers a frame when the window repaints, so a still screen would stall the recording.
await page.evaluate(() => {
  const beat = document.body.appendChild(document.createElement("div"))
  beat.style.cssText = "position:fixed;right:0;bottom:0;width:2px;height:2px;z-index:2147483647;pointer-events:none;background:#fff"
  beat.animate([{ opacity: 0.02 }, { opacity: 0.04 }], { duration: 500, iterations: Infinity, direction: "alternate" })
})

const [handle, owner, out] = process.argv.slice(2)
const recorder = Bun.spawn(
  ["powershell", "-ExecutionPolicy", "Bypass", "-File", path.join(homedir(), ".blackbean/skills/jeffrey-agent-toolbox-skill/scripts/windows/record_region.ps1"),
    "-WindowHandle", handle, "-ProcessId", owner, "-Seconds", "26", "-Out", path.resolve(out)],
  { stdout: "inherit", stderr: "inherit" },
)

const started = Date.now()
await sleep(3500)
await press(page, page.getByRole("button", { name: "新建会话" }))
await press(page, page.getByRole("textbox").last())
await type(page, "给首页加一个下载按钮")
await page.keyboard.press("Enter")
await page.getByText("改动可以在右侧查看").waitFor()
await sleep(1200)
await press(page, page.getByRole("button", { name: "切换工作区" }))
await press(page, page.getByText("审查", { exact: true }).last())
console.log(`acted for ${((Date.now() - started) / 1000).toFixed(1)}s`)
const code = await recorder.exited
process.exit(code)
