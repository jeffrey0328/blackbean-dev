// Checks the published site in a real browser: every demo plays, no page errors or failed requests, download links are right,
// and no prototype wording is left. Usage: bun .stride/134/build/live.ts
// The server address is read at run time from the machine-local file, so it is not written into this repository.
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { homedir } from "node:os"
import path from "node:path"

const local = readFileSync(path.join(homedir(), ".blackbean/skills/jeffrey-product-ops-skill/local.md"), "utf8")
const ip = local.match(/^SERVER_PRIMARY_IP=(.+)$/m)![1].trim()
const { chromium } = createRequire(path.join(import.meta.dir, "../../../packages/app/package.json"))("@playwright/test")
const origin = "https://blackbean.jeffrey-hub-private.com"
const shots = "D:/BleackBean-Env/tmp/task134"
const problems: string[] = []
const expect = (ok: boolean, message: string) => {
  if (!ok) problems.push(message)
}

// The shipped desktop build comes from the live feed, so a new version does not need editing this script.
const feedText = await (await fetch(`${origin}/latest.yml`)).text()
const feedVersion = feedText.match(/^version: (.+)$/m)?.[1].trim()
const feedPath = feedText.match(/^path: (.+)$/m)?.[1].trim()
const feedSize = Number(feedText.match(/^\s*size: (\d+)/m)?.[1])
if (!feedVersion || !feedPath || !feedSize) throw new Error("The live latest.yml has no version, path and size")
const feedFacts = `版本 ${feedVersion}，约 ${Math.round(feedSize / 1048576)} 兆`

const browser = await chromium.launch({
  channel: "msedge",
  args: [`--host-resolver-rules=MAP blackbean.jeffrey-hub-private.com ${ip}`, "--no-proxy-server"],
})

for (const [width, height] of [[1440, 900], [390, 844]] as const)
  for (const client of ["windows", "android"] as const) {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: "light", isMobile: width < 641, hasTouch: width < 641 })
    const page = await context.newPage()
    const label = `${client}@${width}`
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") problems.push(`console ${label}: ${message.text()}`)
    })
    page.on("pageerror", (error) => problems.push(`pageerror ${label}: ${error.message}`))
    page.on("requestfailed", (request) => {
      // Moving to another demo cancels the range request of the one left behind; that is not a failure.
      if (request.failure()?.errorText === "net::ERR_ABORTED" && new URL(request.url()).pathname.startsWith("/media/")) return
      problems.push(`request failed ${label}: ${request.url()} ${request.failure()?.errorText}`)
    })
    let latestFetched = false
    page.on("response", (response) => {
      if (response.status() < 200 || response.status() >= 400) problems.push(`http ${response.status()} ${label}: ${response.url()}`)
      if (response.url() === `${origin}/latest.yml` && response.status() === 200) latestFetched = true
      if (!response.url().startsWith(origin) && !response.url().startsWith("data:")) problems.push(`external request ${label}: ${response.url()}`)
    })

    const response = await page.goto(`${origin}/#/${client}`, { waitUntil: "load", timeout: 60000 })
    expect(response?.status() === 200, `status ${label}: ${response?.status()}`)
    await page.waitForTimeout(1500)
    expect(latestFetched, `latest.yml not fetched ${label}`)

    const text = await page.evaluate(() => document.body.innerText)
    expect(!text.includes("原型"), `prototype wording ${label}`)
    const links = await page.evaluate(() => ({
      desktop: Array.from(document.querySelectorAll<HTMLAnchorElement>("a[data-desktop-link]")).map((node) => node.getAttribute("href")),
      android: Array.from(document.querySelectorAll<HTMLAnchorElement>("a[download]")).map((node) => [node.getAttribute("href"), node.hasAttribute("download")]),
      facts: document.querySelector("[data-desktop-facts]")!.textContent,
    }))
    if (client === "windows") {
      expect(links.desktop.length === 2 && links.desktop.every((href) => href === `/download/${feedPath}`), `desktop links ${label}: ${JSON.stringify(links.desktop)}`)
      expect(links.facts?.includes(feedFacts), `desktop facts ${label}: ${links.facts}`)
    }
    if (client === "android") {
      const packages = links.android.map(([href, download]) => ({ href: href ?? "", download }))
      expect(packages.length === 2 && packages.every((item) => item.download && /^\/download\/BlackBean-1\.3\.0-android\.apk$/.test(item.href)), `android links ${label}: ${JSON.stringify(links.android)}`)
    }

    const videos = page.locator(`#panel-${client} video`)
    const count = await videos.count()
    expect(count === (client === "windows" ? 10 : 5), `${label}: ${count} demos`)
    for (let index = 0; index < count; index++) {
      const video = videos.nth(index)
      await video.evaluate((node: HTMLVideoElement) => node.scrollIntoView({ block: "center" }))
      const reached = await video
        .evaluate(
          (node: HTMLVideoElement) =>
            new Promise<boolean>((resolve) => {
              const timer = setTimeout(() => resolve(false), 10000)
              node.addEventListener("timeupdate", () => {
                if (node.currentTime <= 0.2) return
                clearTimeout(timer)
                resolve(true)
              })
            }),
        )
        .catch(() => false)
      const state = await video.evaluate((node: HTMLVideoElement) => ({ paused: node.paused, width: node.videoWidth, seconds: node.duration }))
      expect(reached && !state.paused && state.width > 0, `${label} demo ${index + 1}: ${JSON.stringify(state)} reached=${reached}`)
    }

    if (width === 1440 && client === "windows") await page.screenshot({ path: `${shots}/live-desktop.png` })
    if (width === 390 && client === "android") await page.screenshot({ path: `${shots}/live-phone.png` })
    await page.screenshot({ path: `${shots}/live-${client}-${width}.png` })
    console.log(`${label}: ${count} demos checked`)
    await context.close()
  }

await browser.close()
console.log(problems.length ? problems.join("\n") : "live site: all checks passed")
process.exit(problems.length ? 1 : 0)
