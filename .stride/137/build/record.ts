// Records the desktop flow: add provider -> fetch models -> pick two -> fill -> fetch again -> untick one -> fill.
import path from "node:path"
import { createRequire } from "node:module"
import { prepare, press, sleep, type } from "./pointer"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const [handle, out] = process.argv.slice(2)
await Bun.write(path.join(out, ".keep"), "")
const browser = await chromium.connectOverCDP("http://127.0.0.1:9533", { noDefaults: true })
const page = browser.contexts().flatMap((c: any) => c.pages())[0]
page.setDefaultTimeout(20_000)

const button = (name: string) => page.getByRole("button", { name, exact: true })
const dialog = () => page.getByRole("dialog").last()
const words = (value: string) => page.getByText(value, { exact: true })

// Fresh start: close any open dialog and go to settings -> providers.
for (let i = 0; i < 4; i++) await page.keyboard.press("Escape")
await sleep(600)
await page.keyboard.press("Control+,")
await sleep(1200)
const settings = page.getByTestId("settings-screen")
await settings.getByRole("tab", { name: "提供商与模型", exact: true }).click()
await sleep(700)
await dialog().getByText("示例", { exact: true }).click()
await sleep(700)
await button("添加连接").click()
await sleep(700)
await dialog().getByPlaceholder("例如：我的服务").fill("示例服务")
await dialog().getByPlaceholder("https://api.example.com/v1").fill("http://127.0.0.1:9534/v1")
await dialog().getByPlaceholder("API 密钥").fill("demo-key")
await sleep(500)
await dialog().getByRole("button", { name: "获取模型" }).click()
const fetched = page.getByRole("dialog", { name: "获取的模型", exact: true })
await fetched.getByText("sample-fast", { exact: true }).first().waitFor()
await sleep(500)
for (const model of ["sample-pro", "sample-code"]) await press(page, fetched.getByText(model, { exact: true }).last(), 250)
await press(page, button("填入选中"), 1200)

await prepare(page)
await sleep(600)
await page.mouse.move(760, 430)
const ffmpeg = process.env.FFMPEG!
const file = path.resolve(out, "raw.mp4")
const recorder = Bun.spawn(
  [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-filter_complex",
    `gfxcapture=hwnd=${handle}:capture_cursor=0:max_framerate=60:width=-2:height=-2,hwdownload,format=bgra,fps=60`,
    "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", "-t", "90", file],
  { stdin: "pipe", stdout: "inherit", stderr: "inherit" },
)
await sleep(1500)
const failure = await (async () => {
  // Start state: the form rows show the two filled models.
  await sleep(800)
  // Fetch again, so the filled models show as already added.
  await press(page, dialog().getByRole("button", { name: "获取模型" }), 1200)
  const again = page.getByRole("dialog", { name: "获取的模型", exact: true })
  await again.getByText("sample-fast", { exact: true }).first().waitFor()
  await sleep(900)
  // Untick the first filled model: its label changes to "will be removed".
  await press(page, again.getByRole("checkbox", { name: /sample-pro/ }), 900)
  await page.screenshot({ path: path.resolve(out, "removing.png") })
  await sleep(1100)
  await press(page, button("填入选中"), 1400)
  // Result: only the remaining model stays in the form.
  const labels = await dialog().getByLabel("模型 ID", { exact: true }).evaluateAll((nodes) => nodes.map((n) => (n as HTMLInputElement).value))
  console.log("after apply:", JSON.stringify(labels))
  await sleep(1800)
})().then(() => undefined, (error: Error) => error)
if (failure) await page.screenshot({ path: path.resolve(out, "failed.png") })
await sleep(500)
recorder.stdin.write("q\n")
recorder.stdin.flush()
await recorder.exited
console.log(failure ? `FAILED ${failure.message.slice(0, 300)}` : "recorded")
await browser.close()
process.exit(failure ? 1 : 0)


