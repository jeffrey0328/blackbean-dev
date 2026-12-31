// Records the phone feature clips from the running demo world at a phone viewport, 60 frames a second.
// Usage: bun .stride/134/build/clips-phone.ts <raw out dir> <clip>...   with FFMPEG set.
import path from "node:path"
import { createRequire } from "node:module"
import { mkdir, rm } from "node:fs/promises"
import { prepare, press, sleep, type } from "./pointer"

const root = path.resolve(import.meta.dir, "../../..")
const require = createRequire(path.join(root, "packages/app/package.json"))
const { chromium } = require("@playwright/test")
const [out, ...names] = process.argv.slice(2)
await mkdir(out, { recursive: true })
const ffmpeg = process.env.FFMPEG!
const base = "http://localhost:9550"

// The "camera" the scanner reads: the computer's pairing link as a QR code, held in frame.
const { encode } = await import(path.join(root, "node_modules/.bun/uqr@0.1.3/node_modules/uqr/dist/index.mjs"))
const code: { data: boolean[][]; size: number } = encode(`${base}/blackbean/#pair=sample`, { border: 2 })
const [width, height] = [640, 640]
const scale = Math.floor(420 / code.size)
const offset = Math.floor((width - code.size * scale) / 2)
const pixels = new Uint8Array(width * height).fill(120)
for (let y = 0; y < code.size * scale; y++)
  for (let x = 0; x < code.size * scale; x++)
    pixels[(y + offset) * width + x + offset] = code.data[Math.floor(y / scale)][Math.floor(x / scale)] ? 0 : 255
await Bun.write(path.join(out, "qr.pgm"), Buffer.concat([Buffer.from(`P5\n${width} ${height}\n255\n`), pixels]))
const camera = path.join(out, "qr.y4m")
// The camera starts out of focus, so the code is seen in the viewfinder before the scan lands.
const still = ["-loop", "1", "-framerate", "25", "-t"]
await Bun.spawn([ffmpeg, "-y", "-loglevel", "error", ...still, "1.8", "-i", path.join(out, "qr.pgm"), ...still, "6", "-i", path.join(out, "qr.pgm"),
  "-filter_complex", "[0:v]boxblur=9:2[soft];[soft][1:v]concat=n=2:v=1", "-pix_fmt", "yuv420p", camera]).exited

const browser = await chromium.launch({
  channel: "msedge",
  // Without the forced scale factor the screencast delivers frames at CSS size.
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${camera}`, "--force-device-scale-factor=2"],
})

const paired = (ids: string) => fetch(`${base}/control/paired?ids=${ids}`)
const compose = async (page: any, value: string) => {
  await press(page, page.getByLabel("提示词"), 200)
  await type(page, value)
  await press(page, page.getByRole("button", { name: "发送" }), 300)
  // Off the composer, or its buttons keep showing their hover tips.
  await page.mouse.move(340, 420, { steps: 8 })
}
const plus = (page: any) => page.locator("button:visible").last()
async function open(page: any, title: string) {
  await page.getByText(title, { exact: true }).first().click()
  await sleep(1500)
}
// A new conversation in the first project, ready for typing.
async function fresh(page: any) {
  await plus(page).click()
  await sleep(1800)
}

const clips: Record<string, { paired: string; setup?(page: any): Promise<void>; act(page: any): Promise<void> }> = {
  connect: {
    paired: "",
    async act(page) {
      await sleep(600)
      await press(page, page.getByRole("button", { name: "扫描二维码" }), 300)
      await page.getByText("等待电脑确认").waitFor()
      await page.getByRole("button", { name: "确认" }).waitFor()
      await sleep(900)
      await press(page, page.getByRole("button", { name: "确认" }), 2200)
    },
  },
  conversation: {
    paired: "demo,study",
    async act(page) {
      await press(page, plus(page), 1400)
      await compose(page, "看看今天要做什么")
      await page.getByText("今天有两件事").waitFor()
    },
  },
  cards: {
    paired: "demo,study",
    setup: fresh,
    async act(page) {
      await compose(page, "帮我整理发布说明")
      await page.getByRole("option", { name: /普通用户/ }).waitFor()
      await sleep(900)
      await press(page, page.getByRole("option", { name: /普通用户/ }))
      await press(page, page.getByRole("button", { name: "发送", exact: true }).last())
      await page.getByRole("radio", { name: /允许一次/ }).waitFor()
      await sleep(1100)
      await press(page, page.getByRole("radio", { name: /允许一次/ }))
      await press(page, page.getByRole("button", { name: "确认", exact: true }))
      await page.getByText("按普通用户的口吻整理好了").waitFor()
    },
  },
  secret: {
    paired: "demo,study",
    setup: fresh,
    async act(page) {
      await compose(page, "帮我登录测试服务器检查一下版本")
      await page.locator("input[type=password]").waitFor()
      await sleep(900)
      await press(page, page.locator("input[type=password]"), 200)
      await type(page, "Sample-Pass-2026", 900)
      await press(page, page.getByRole("button", { name: "提交", exact: true }))
      await page.getByText("密码收到了").waitFor()
    },
  },
  devices: {
    paired: "demo,study",
    async act(page) {
      await press(page, page.getByText("工作电脑", { exact: true }).first(), 900)
      await press(page, page.getByText("书房电脑", { exact: true }).last(), 2000)
      await press(page, page.getByText("整理发布清单", { exact: true }).first(), 2200)
      await press(page, page.getByRole("button", { name: "返回会话列表" }), 1200)
    },
  },
}

for (const name of names) {
  const clip = clips[name]
  if (!clip) throw new Error(`Unknown clip ${name}`)
  await paired(clip.paired)
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "zh-CN",
    colorScheme: "light",
    serviceWorkers: "block",
    permissions: ["camera"],
  })
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)
  await page.goto(`${base}/blackbean/`)
  await sleep(3500)
  await clip.setup?.(page)
  await prepare(page, true)
  await page.mouse.move(300, 640)

  const folder = path.join(out, `${name}-frames`)
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  const frames: { file: string; at: number }[] = []
  const writes: Promise<unknown>[] = []
  const session = await context.newCDPSession(page)
  session.on("Page.screencastFrame", (frame: { data: string; sessionId: number; metadata: { timestamp: number } }) => {
    const file = path.join(folder, `${String(frames.length).padStart(5, "0")}.jpg`)
    frames.push({ file, at: frame.metadata.timestamp })
    writes.push(Bun.write(file, Buffer.from(frame.data, "base64")))
    void session.send("Page.screencastFrameAck", { sessionId: frame.sessionId }).catch(() => {})
  })
  await session.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 })
  await sleep(500)
  const failure = await clip.act(page).then(
    () => undefined,
    (error: Error) => error,
  )
  if (failure) await page.screenshot({ path: path.join(out, `${name}-failed.png`), scale: "css" })
  await sleep(1800)
  await session.send("Page.stopScreencast")
  await Promise.all(writes)
  await context.close()

  // Each frame is shown until the next one arrived, then the whole is resampled to a steady 60.
  await Bun.write(
    path.join(folder, "list.txt"),
    frames.map((frame, index) => `file '${frame.file.replaceAll("\\", "/")}'\nduration ${Math.max(0.001, (frames[index + 1]?.at ?? frame.at + 0.5) - frame.at).toFixed(4)}`).join("\n"),
  )
  await Bun.spawn(
    [ffmpeg, "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(folder, "list.txt"), "-vf", "fps=60", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", path.join(out, `${name}.mp4`)],
    { stdout: "inherit", stderr: "inherit" },
  ).exited
  const seconds = frames.at(-1)!.at - frames[0].at
  console.log(failure ? `${name} FAILED ${failure.message.slice(0, 300)}` : `${name} recorded ${seconds.toFixed(1)}s, ${(frames.length / seconds).toFixed(0)} frames a second`)
  if (failure) process.exit(1)
}
await browser.close()
process.exit(0)
