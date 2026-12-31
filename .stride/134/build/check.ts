// Screenshots ../shots and checks the prototype. Usage: bun .stride/134/build/check.ts
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const url = pathToFileURL(path.join(import.meta.dir, "../prototype/index.html")).href
const releases: { tagName: string; body: string }[] = await Bun.file(path.join(import.meta.dir, "releases.json")).json()
const pages = [
  { name: "download", hash: "#/", title: "下载 · 黑豆" },
  { name: "install", hash: "#/install", title: "安装与配对 · 黑豆" },
  { name: "changelog", hash: "#/changelog", title: "更新日志 · 黑豆" },
  { name: "android", hash: "#/android", title: "下载 · 黑豆" },
]
const problems: string[] = []
const expect = (ok: boolean, message: string) => {
  if (!ok) problems.push(message)
}

const browser = await chromium.launch({ channel: "msedge" })
// Stills and measurements are taken with motion reduced, so nothing is caught half way.
async function open(width: number, height: number, colorScheme: "light" | "dark", hash = "", reducedMotion: "reduce" | "no-preference" = "reduce") {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion, isMobile: width < 641, hasTouch: width < 641 })
  const page = await context.newPage()
  page.on("console", (message: { type(): string; text(): string }) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(`console: ${message.text()}`)
  })
  page.on("pageerror", (error: Error) => problems.push(`pageerror: ${error.message}`))
  page.on("request", (request: { url(): string }) => {
    if (!/^(file|data):/.test(request.url())) problems.push(`external request: ${request.url()}`)
  })
  await page.goto(url + hash)
  return page
}

for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }])
  for (const scheme of ["light", "dark"] as const)
    for (const item of pages) {
      const page = await open(size.width, size.height, scheme, item.hash)
      const name = `${item.name}-${size.width}x${size.height}-${scheme}`
      await page.screenshot({ path: path.join(import.meta.dir, `../shots/${name}.png`) })
      await page.screenshot({ path: path.join(import.meta.dir, `../shots/full/${name}.png`), fullPage: true })
      await page.context().close()
    }

for (const width of [320, 360, 390, 641, 768, 901, 1440, 2500])
  for (const item of pages) {
    const page = await open(width, 900, "light", item.hash)
    if (width === 360 || width === 2500) await page.screenshot({ path: path.join(import.meta.dir, `../shots/full/${item.name}-${width}.png`), fullPage: true })
    const result = await page.evaluate(() => {
      const width = document.documentElement.clientWidth
      const visible = Array.from(document.querySelectorAll("a, button")).filter((node) => node.getClientRects().length)
      return {
        over: document.documentElement.scrollWidth - width,
        nav: document.querySelector(".nav")!.scrollWidth - document.querySelector(".nav")!.clientWidth,
        // Links inside a sentence are exempt from the target size.
        small: visible
          .filter((node) => getComputedStyle(node).display !== "inline" && node.getBoundingClientRect().height < 44)
          .map((node) => node.textContent!.trim()),
        outside: Array.from(document.querySelectorAll("main *"))
          .filter((node) => node.getClientRects().length && node.getBoundingClientRect().right > width + 0.5)
          .map((node) => node.tagName),
      }
    })
    expect(result.over <= 0, `${item.name}@${width}: horizontal overflow ${result.over}`)
    expect(result.nav <= 0, `${item.name}@${width}: nav overflow ${result.nav}`)
    expect(!result.small.length, `${item.name}@${width}: small targets ${result.small}`)
    expect(!result.outside.length, `${item.name}@${width}: outside ${result.outside}`)
    await page.context().close()
  }

for (const width of [360, 1440]) {
  const page = await open(width, 800, "light")
  const at = async (item: (typeof pages)[number], step: string) => {
    await page.waitForFunction((title: string) => document.title === title, item.title, { timeout: 3000 }).catch(() => {})
    const state = await page.evaluate(() => ({
      title: document.title,
      shown: document.querySelectorAll("[data-page]:not([hidden])").length,
      current: document.querySelector('.nav [aria-current="page"]')?.getAttribute("href"),
    }))
    expect(state.title === item.title && state.shown === 1 && state.current === item.hash, `${step}@${width}: ${JSON.stringify(state)}`)
  }
  await at(pages[0], "start")
  await page.click('.nav a[href="#/install"]')
  await at(pages[1], "nav install")
  await page.evaluate(() => scrollTo(0, 500))
  await page.waitForFunction(() => scrollY > 300)
  const before = await page.evaluate(() => scrollY)
  await page.click('.nav a[href="#/changelog"]')
  await at(pages[2], "nav changelog")
  expect((await page.evaluate(() => scrollY)) === 0, `changelog@${width} does not start at the top`)
  await page.click('.nav a[href="#/"]')
  await at(pages[0], "nav download")
  await page.goBack()
  await at(pages[2], "back 1")
  await page.goBack()
  await at(pages[1], "back 2")
  const after = await page.evaluate(() => scrollY)
  expect(Math.abs(after - before) < 2, `back@${width}: scroll ${before} -> ${after}`)
  await page.goForward()
  await at(pages[2], "forward")

  // Only the chosen client is visible, and the choice survives leaving the page.
  const client = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>(".panel"))
        .filter((node) => node.checkVisibility({ checkVisibilityCSS: true }))
        .map((node) => node.dataset.client)
        .join(),
    )
  await page.goto(url)
  expect((await client()) === "windows", `default client@${width}: ${await client()}`)
  const before_ = await page.evaluate(() => document.querySelector(".footer")!.getBoundingClientRect().top)
  await page.click("#tab-android")
  expect((await client()) === "android", `android tab@${width}: ${await client()}`)
  const after_ = await page.evaluate(() => document.querySelector(".footer")!.getBoundingClientRect().top)
  if (width > 900) expect(before_ === after_, `switching moved the footer@${width}: ${before_} -> ${after_}`)
  await page.press("#tab-android", "ArrowLeft")
  expect((await client()) === "windows", `arrow key@${width}: ${await client()}`)
  await page.click("#tab-android")
  await page.click('#panel-android a[href="#/install/android"]')
  await at(pages[1], "android steps")
  await page.goBack()
  await page.waitForFunction(() => document.title === "下载 · 黑豆")
  expect((await client()) === "android", `back keeps android@${width}: ${await client()}`)
  await page.click('.nav a[href="#/install"]')
  await page.click('#windows a[href="#/windows"]')
  await page.waitForFunction(() => document.title === "下载 · 黑豆")
  expect((await client()) === "windows", `windows link@${width}: ${await client()}`)
  await page.goto(url)
  await page.click("#panel-windows [data-download]")
  await page.waitForSelector(".toast[data-open]")
  await page.waitForTimeout(250)
  await page.screenshot({ path: path.join(import.meta.dir, `../shots/full/toast-${width}.png`) })

  const theme = () => page.evaluate(() => document.documentElement.dataset.theme)
  await page.click(".theme")
  expect((await theme()) === "dark", "toggle to dark")
  await page.reload()
  expect((await theme()) === "dark", "dark survives reload")
  await page.click(".theme")
  await page.emulateMedia({ colorScheme: "dark" })
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark", null, { timeout: 2000 }).catch(() => {})
  expect((await theme()) === "dark", "follows the system again")
  await page.context().close()
}

for (const scheme of ["light", "dark"] as const) {
  const page = await open(1440, 900, scheme)
  const low = await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>("[data-page]").forEach((node) => (node.hidden = false))
    const parse = (color: string) => color.match(/[\d.]+/g)!.map(Number)
    const luminance = (rgb: number[]) => {
      const [r, g, b] = rgb.slice(0, 3).map((value) => {
        const part = value / 255
        return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const background = (node: Element | null): number[] => {
      if (!node) return [255, 255, 255]
      const color = parse(getComputedStyle(node).backgroundColor)
      return color.length === 4 && color[3] === 0 ? background(node.parentElement) : color
    }
    return Array.from(document.querySelectorAll("body *"))
      .filter((node) => node.getClientRects().length && Array.from(node.childNodes).some((child) => child.nodeType === 3 && child.textContent!.trim()))
      .map((node) => {
        const pair = [luminance(parse(getComputedStyle(node).color)), luminance(background(node))].sort((a, b) => b - a)
        return { ratio: (pair[0] + 0.05) / (pair[1] + 0.05), text: node.textContent!.trim().slice(0, 16) }
      })
      .sort((a, b) => a.ratio - b.ratio)[0]
  })
  console.log(`${scheme}: lowest contrast ${low.ratio.toFixed(2)} (${low.text})`)
  expect(low.ratio >= 4.5, `${scheme}: contrast ${low.ratio}`)
  await page.context().close()
}

// Only the demo on screen plays; it can be paused; with reduced motion it waits for the reader.
for (const motion of ["no-preference", "reduce"] as const) {
  const page = await open(1440, 900, "light", "", motion)
  const playing = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll("video"))
        .filter((node) => !node.paused)
        .map((node) => node.closest<HTMLElement>(".panel")!.dataset.client)
        .join(),
    )
  const settle = () => page.waitForTimeout(600)
  await settle()
  expect((await playing()) === (motion === "reduce" ? "" : "windows"), `${motion} windows demo: ${await playing()}`)
  await page.click("#tab-android")
  await settle()
  expect((await playing()) === (motion === "reduce" ? "" : "android"), `${motion} android demo: ${await playing()}`)
  await page.click("#panel-android [data-play]")
  await settle()
  expect((await playing()) === (motion === "reduce" ? "android" : ""), `${motion} play button: ${await playing()}`)
  await page.click('.nav a[href="#/changelog"]')
  await settle()
  expect((await playing()) === "", `${motion} off the page: ${await playing()}`)
  await page.context().close()
}

// Every feature plays its own clip.
for (const [width, client] of [[1440, "windows"], [1440, "android"], [390, "windows"], [390, "android"]] as const) {
  const page = await open(width, 900, "light", `#/${client}`, "no-preference")
  const buttons = page.locator(`#panel-${client} .features button`)
  const seen = new Set<string>()
  for (let index = 0; index < (await buttons.count()); index++) {
    await buttons.nth(index).click()
    const video = page.locator(`#panel-${client} video`)
    await page
      .waitForFunction((id: string) => {
        const node = document.querySelector<HTMLVideoElement>(`#panel-${id} video`)!
        return !node.paused && node.currentTime > 0.2
      }, client, { timeout: 8000 })
      .catch(() => {})
    const state = await video.evaluate((node: HTMLVideoElement) => ({ paused: node.paused, width: node.videoWidth, src: node.src.length, seconds: node.duration }))
    const name = await buttons.nth(index).textContent()
    expect(!state.paused && state.width > 0, `${client}@${width} ${name}: ${JSON.stringify(state)}`)
    seen.add(`${state.src}/${state.seconds}`)
  }
  expect(seen.size === (await buttons.count()), `${client}@${width}: ${seen.size} different clips for ${await buttons.count()} features`)
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(over <= 0, `${client}@${width}: overflow ${over}`)
  console.log(`${client}@${width}: ${await buttons.count()} features play`)
  if (width === 1440 || client === "android") {
    await buttons.nth(client === "windows" ? 9 : 2).click()
    await page.waitForTimeout(5000)
    await page.screenshot({ path: path.join(import.meta.dir, `../shots/full/feature-${client}-${width}.png`), fullPage: true })
  }
  await page.context().close()
}

// Motion plays by default and not at all when the system asks for less of it.
for (const motion of ["no-preference", "reduce"] as const) {
  const page = await open(1440, 900, "light", "", motion)
  await page.click("#tab-android")
  const running = await page.evaluate(() => document.getAnimations().length)
  expect(motion === "reduce" ? running === 0 : running > 0, `${motion}: ${running} animations`)
  await page.context().close()
}

// The page text of each release must equal GitHub's note with only the Markdown marks removed.
const page = await open(1440, 900, "light", "#/changelog")
const shown: string[] = await page.evaluate(() =>
  Array.from(document.querySelectorAll(".notes")).map((node) =>
    Array.from(node.querySelectorAll("h3, li")).map((item) => item.textContent).join("\n"),
  ),
)
releases.forEach((item, index) => {
  const source = item.body.split(/\r?\n/).filter((line) => line.trim()).map((line) => line.trimEnd().replace(/^(## |- )/, "").replaceAll("`", "")).join("\n")
  expect(source === shown[index], `${item.tagName}: notes differ`)
})
await browser.close()
console.log(problems.length ? problems.join("\n") : "all checks passed")
process.exit(problems.length ? 1 : 0)
