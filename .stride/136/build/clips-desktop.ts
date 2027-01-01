// Records the desktop private-input clip from the running demo world, 60 frames a second, window capture only.
// Usage: bun .stride/136/build/clips-desktop.ts <window handle> <raw out dir> with FFMPEG set.
// Question card, then the private input card: collapsed and opened again, typed and submitted.
import path from "node:path"
import { createRequire } from "node:module"
import { mkdir } from "node:fs/promises"
import { prepare, press, sleep, type } from "./pointer"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const [handle, out] = process.argv.slice(2)
await mkdir(out, { recursive: true })

const browser = await chromium.connectOverCDP("http://127.0.0.1:9533", { noDefaults: true })
const page = browser.contexts().flatMap((context: { pages(): unknown[] }) => context.pages())[0]
page.setDefaultTimeout(20_000)

const prompt = () => page.getByLabel("提示词").last()
const button = (name: string) => page.getByRole("button", { name, exact: true })

async function fresh() {
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: "新建会话" }).first().click()
  await sleep(1500)
}
async function ask(value: string) {
  await press(page, prompt(), 200)
  await type(page, value)
  await page.keyboard.press("Enter")
}

async function act() {
  await ask("帮我整理发布说明")
  await page.getByRole("option", { name: /普通用户/ }).waitFor()
  await sleep(1200)
  await press(page, page.getByRole("option", { name: /普通用户/ }))
  await press(page, button("提交"))
  await page.getByRole("radio", { name: /允许一次/ }).waitFor()
  await sleep(1200)
  await press(page, page.getByRole("radio", { name: /允许一次/ }))
  await press(page, button("确认"))
  await page.getByText("按普通用户的口吻整理好了").waitFor()
  await sleep(1200)

  await ask("帮我登录测试服务器检查一下版本")
  await page.locator("input[type=password]").waitFor()
  await sleep(1400)
  await press(page, page.getByRole("button", { name: "收起问题", exact: true }), 1600)
  await press(page, page.getByRole("button", { name: "展开问题", exact: true }), 1400)
  await press(page, page.locator("input[type=password]"), 300)
  await type(page, "Sample-Pass-2026", 1200)
  await press(page, button("提交"))
  await page.getByText("密码收到了").waitFor()
}

// A window that opened before the sample conversations existed has not listed their project yet.
if (!(await page.getByRole("button", { name: "新建会话" }).count())) {
  await page.reload()
  await sleep(6000)
}

const ffmpeg = process.env.FFMPEG!
await prepare(page)
await fresh()
await prepare(page)
await page.mouse.move(760, 430)
const file = path.resolve(out, "private.mp4")
const recorder = Bun.spawn(
  [
    ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-filter_complex",
    `gfxcapture=hwnd=${handle}:capture_cursor=0:max_framerate=60:width=-2:height=-2,hwdownload,format=bgra,fps=60`,
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", "-t", "120", file,
  ],
  { stdin: "pipe", stdout: "inherit", stderr: "inherit" },
)
await sleep(1500)
const failure = await act().then(
  () => undefined,
  (error: Error) => error,
)
if (failure) await page.screenshot({ path: path.resolve(out, "private-failed.png") })
await sleep(1800)
recorder.stdin.write("q\n")
recorder.stdin.flush()
await recorder.exited
console.log(failure ? `private FAILED ${failure.message.slice(0, 300)}` : "private recorded")
process.exit(failure ? 1 : 0)
