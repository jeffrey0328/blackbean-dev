// Records the phone web build, talking to the running desktop demo's service, at a phone viewport.
// Usage: bun phone-demo.ts <relay build's parent dir> <demo home> <video dir>
// The relay build comes from .stride/29/build.mjs with VITE_OPENCODE_SERVER_MODE=relay.
import path from "node:path"
import { createRequire } from "node:module"
import { homedir } from "node:os"
import { pathToFileURL } from "node:url"
import { copyFile } from "node:fs/promises"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const { installOverlay, press, type, sleep } = await import(
  pathToFileURL(path.join(homedir(), ".blackbean/skills/jeffrey-agent-toolbox-skill/scripts/demo_overlay.mjs")).href
)
const [build, home, videos] = process.argv.slice(2).map((item) => path.resolve(item))
const service: { url: string; password: string } = await Bun.file(path.join(home, "state/opencode/service.json")).json()

await copyFile(path.join(root, "packages/app/public/assets/Inter.ttf"), path.join(build, "blackbean/assets/Inter.ttf"))
const index = (await Bun.file(path.join(build, "blackbean/index.html")).text()).replace(
  "<head>",
  `<head><script>localStorage.setItem("opencode.global.dat:language", '{"locale":"zh"}')</script>`,
)

// Stands in for the relay: one paired computer, whose API is the demo's own background service.
const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  idleTimeout: 0,
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === "/opencode/hub/devices") return Response.json([{ id: "demo", name: "工作电脑", online: true }])
    if (url.pathname.includes("/api/")) {
      const headers = new Headers(request.headers)
      headers.set("authorization", `Basic ${btoa(`opencode:${service.password}`)}`)
      headers.delete("host")
      headers.delete("origin")
      // A compressed event stream would sit in the decompressor instead of reaching the page as it happens.
      headers.set("accept-encoding", "identity")
      const response = await fetch(new URL(url.pathname.slice(url.pathname.indexOf("/api/")) + url.search, service.url), {
        method: request.method,
        headers,
        body: request.body,
      })
      // Bun has already decompressed the body, so the headers describing the compressed one have to go.
      const passed = new Headers(response.headers)
      passed.delete("content-encoding")
      passed.delete("content-length")
      if (!passed.get("content-type")?.includes("text/event-stream"))
        return new Response(response.body, { status: response.status, headers: passed })
      // Written chunk by chunk and flushed, so live events are not held back.
      return new Response(
        new ReadableStream({
          type: "direct",
          async pull(controller) {
            for await (const chunk of response.body!) {
              controller.write(chunk)
              await controller.flush()
            }
          },
        }),
        { status: response.status, headers: passed },
      )
    }
    const file = Bun.file(path.join(build, url.pathname))
    if (url.pathname.startsWith("/blackbean/") && !url.pathname.endsWith("/") && (await file.exists())) return new Response(file)
    return new Response(index, { headers: { "content-type": "text/html; charset=utf-8" } })
  },
})

const size = { width: 390, height: 844 }
const browser = await chromium.launch({ channel: "msedge" })
const context = await browser.newContext({
  viewport: size,
  isMobile: true,
  hasTouch: true,
  locale: "zh-CN",
  colorScheme: "light",
  serviceWorkers: "block",
  recordVideo: { dir: videos, size },
})
const page = await context.newPage()
page.setDefaultTimeout(20_000)
const started = Date.now()
const mark = async (name: string) => {
  console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${name}`)
  await page.screenshot({ path: path.join(videos, `${name}.png`) })
}
page.on("pageerror", (error: Error) => console.log("pageerror", error.message))
page.on("response", (response: { status(): number; url(): string }) => {
  if (response.url().includes("/api/") || response.status() >= 400) console.log(response.status(), response.url())
})
await page.goto(`http://localhost:${server.port}/blackbean/`)
const row = page.getByText("首页加下载按钮", { exact: true })
await row.waitFor().catch(async (error: Error) => {
  await page.screenshot({ path: path.join(videos, "failed.png") })
  throw error
})
await installOverlay(page)
// A finger, not a mouse pointer.
await page.evaluate(() => {
  document.getElementById("demo-caption")?.remove()
  const cursor = document.getElementById("demo-cursor")!
  cursor.innerHTML = ""
  cursor.style.cssText += ";width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;background:rgba(20,20,20,.22);border:2px solid rgba(255,255,255,.8)"
})
await page.mouse.move(300, 600)
await sleep(1500)
await mark("list")
await press(page, row)
await page.getByText("改动可以在右侧查看").waitFor()
await mark("conversation")
await press(page, page.getByRole("textbox").last())
await type(page, "按钮文字改成“立即下载”")
await mark("typed")
await press(page, page.getByRole("button", { name: "发送" }))
await page.getByText("按钮上现在写的是").waitFor()
await sleep(2500)
await mark("done")

const video = page.video()
await context.close()
await video.saveAs(path.join(videos, "phone-raw.webm"))
await browser.close()
server.stop(true)
process.exit(0)
