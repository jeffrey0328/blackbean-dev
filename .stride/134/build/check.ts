// Screenshots ../shots and checks the prototype. Usage: bun .stride/134/build/check.ts
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const url = pathToFileURL(path.join(import.meta.dir, "../prototype/index.html")).href
const releases: { tagName: string; body: string }[] = await Bun.file(path.join(import.meta.dir, "releases.json")).json()
const pages = [
  { name: "agent", hash: "#/agent", title: "Agent · BlackBean" },
  { name: "changelog", hash: "#/changelog", title: "更新日志 · BlackBean" },
  { name: "android", hash: "#/android", title: "Agent · BlackBean" },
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

for (const width of [320, 360, 390, 641, 1440]) {
  const page = await open(width, 800, "light")
  const at = async (item: (typeof pages)[number], step: string) => {
    await page.waitForFunction((title: string) => document.title === title, item.title, { timeout: 3000 }).catch(() => {})
    const state = await page.evaluate(() => ({
      title: document.title,
      shown: document.querySelectorAll("[data-page]:not([hidden])").length,
      current: document.querySelector('.nav [aria-current="page"]')?.getAttribute("href"),
      product: document.querySelector("[aria-controls=products]")?.hasAttribute("data-current"),
    }))
    const home = item === pages[0]
    expect(state.title === item.title && state.shown === 1 && state.current === (home ? undefined : item.hash) && state.product === home, `${step}@${width}: ${JSON.stringify(state)}`)
  }
  const menu = () => page.locator("#products").isVisible()
  const clients = () => page.locator("#agent-clients").isVisible()
  const agent = page.locator("#products > li > button")
  const opener = page.locator("[aria-controls=products]")
  const pointer = width >= 641
  await at(pages[0], "start")

  // The first level lists the product name only. Agent opens the clients by hover (mouse), click or Enter.
  await opener.click()
  expect(await menu(), `menu opens@${width}`)
  expect(!(await clients()), `clients hidden on open@${width}`)
  expect(!(await page.locator('#products a[href="#/windows"]').isVisible()), `windows hidden on open@${width}`)
  const box = (await page.locator("#products").boundingBox())!
  expect(box.x >= 0 && box.x + box.width <= width, `menu inside@${width}: ${box.x} ${box.width}`)
  if (pointer) {
    await agent.hover()
    expect(await clients(), `hover opens clients@${width}`)
    await page.locator('#products a[href="#/android"]').hover()
    expect(await clients(), `pointer reaches clients@${width}`)
  }
  await agent.click()
  expect(await clients(), `click opens clients@${width}`)
  const list = (await page.locator("#agent-clients").boundingBox())!
  expect(list.x >= 0 && list.x + list.width <= width, `clients inside@${width}: ${list.x} ${list.width}`)
  await page.screenshot({ path: path.join(import.meta.dir, `../shots/full/menu-${width}.png`) })
  await page.keyboard.press("Escape")
  expect(!(await clients()) && (await menu()), `escape closes clients first@${width}`)
  await page.keyboard.press("Escape")
  expect(!(await menu()), `escape closes menu@${width}`)
  await opener.click()
  await agent.focus()
  await page.keyboard.press("Enter")
  expect(await clients(), `keyboard opens clients@${width}`)
  await page.keyboard.press("Escape")
  await page.keyboard.press("Escape")
  expect(!(await menu()), `keyboard escape closes@${width}`)
  await opener.click()
  await agent.click()
  await page.mouse.click(width / 2, 600)
  expect(!(await menu()), `outside click closes@${width}`)

  await page.click('.nav a[href="#/changelog"]')
  await at(pages[1], "nav changelog")
  await page.evaluate(() => scrollTo(0, 500))
  await page.waitForFunction(() => scrollY > 300)
  const before = await page.evaluate(() => scrollY)
  await opener.click()
  await agent.click()
  await page.click('#products a[href="#/windows"]')
  await at(pages[0], "menu choice")
  expect(!(await menu()), `choice closes@${width}`)
  expect((await page.evaluate(() => scrollY)) === 0, `agent@${width} does not start at the top`)
  await page.goBack()
  await at(pages[1], "back")
  const after = await page.evaluate(() => scrollY)
  expect(Math.abs(after - before) < 2, `back@${width}: scroll ${before} -> ${after}`)
  await page.goForward()
  await at(pages[0], "forward")

  // Only the chosen client is visible, and the choice survives leaving the page.
  const client = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>(".panel"))
        .filter((node) => node.checkVisibility({ checkVisibilityCSS: true }))
        .map((node) => node.dataset.client)
        .join(),
    )
  const choose = async (id: string) => {
    await opener.click()
    await agent.click()
    await page.click(`#products a[href="#/${id}"]`)
  }
  // The client switches when the hash change event runs, which is after the click returns.
  const settle = (id: string) =>
    page
      .waitForFunction(
        (want: string) => Array.from(document.querySelectorAll<HTMLElement>(".panel")).some((node) => node.dataset.client === want && node.checkVisibility({ checkVisibilityCSS: true })),
        id,
        { timeout: 3000 },
      )
      .catch(() => {})
  await page.goto(url)
  expect((await client()) === "windows", `default client@${width}: ${await client()}`)
  await choose("android")
  await settle("android")
  expect((await client()) === "android", `android choice@${width}: ${await client()}`)
  await page.goBack()
  await page.waitForTimeout(200)
  await settle("windows")
  expect((await client()) === "windows", `back to windows@${width}: ${await client()}`)
  await page.goForward()
  await page.waitForTimeout(200)
  await settle("android")
  expect((await client()) === "android", `forward to android@${width}: ${await client()}`)
  await page.click('.nav a[href="#/changelog"]')
  await page.goBack()
  await page.waitForFunction(() => document.title === "Agent · BlackBean")
  await settle("android")
  expect((await client()) === "android", `back keeps android@${width}: ${await client()}`)
  await page.click(".brand")
  await settle("android")
  expect((await client()) === "android", `Agent keeps the client@${width}: ${await client()}`)

  await page.goto(url + "#/windows")
  await page.click("#panel-windows .get [data-download]")
  await page.waitForSelector(".toast[data-open]")
  await page.waitForTimeout(250)
  await page.screenshot({ path: path.join(import.meta.dir, `../shots/full/toast-${width}.png`) })

  // The theme follows the system.
  const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const light = await ground()
  await page.emulateMedia({ colorScheme: "dark" })
  expect((await ground()) !== light, `follows the system@${width}`)
  await page.context().close()
}

for (const scheme of ["light", "dark"] as const) {
  const page = await open(1440, 900, scheme)
  const low = await page.evaluate(() => {
    document.querySelectorAll<HTMLElement>("[data-page]").forEach((node) => (node.hidden = false))
    // A mixed colour is reported as color(srgb r g b / a), with channels from 0 to 1.
    const parse = (color: string) => {
      const values = color.match(/[\d.]+/g)!.map(Number)
      return color.startsWith("color(") ? values.map((value, index) => (index < 3 ? value * 255 : value)) : values
    }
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

// A demo plays once it is on screen and only then; each is its own clip.
for (const [width, client] of [[1440, "windows"], [1440, "android"], [390, "windows"], [390, "android"]] as const) {
  const page = await open(width, 900, "light", `#/${client}`, "no-preference")
  const videos = page.locator(`#panel-${client} video`)
  const count = await videos.count()
  const seen = new Set<string>()
  const offscreen = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll("video")).filter((node) => {
        const box = node.getBoundingClientRect()
        return !node.paused && (box.bottom <= 0 || box.top >= innerHeight || !box.width)
      }).length,
    )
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
    const state = await video.evaluate((node: HTMLVideoElement) => ({ paused: node.paused, width: node.videoWidth, src: node.src.length, seconds: node.duration }))
    expect(!state.paused && state.width > 0, `${client}@${width} demo ${index}: ${JSON.stringify(state)} (playback past 0.2s ${reached ? "reached" : "not reached within 10s"})`)
    await page.waitForTimeout(200)
    expect((await offscreen()) === 0, `${client}@${width} demo ${index}: something plays off screen`)
    seen.add(`${state.src}/${state.seconds}`)
  }
  expect(seen.size === count, `${client}@${width}: ${seen.size} different clips for ${count} demos`)
  console.log(`${client}@${width}: ${count} demos play`)

  // Paused by hand, it stays paused when the reader comes back.
  const last = videos.nth(count - 1)
  await page.locator(`#panel-${client} [data-play]`).nth(count - 1).click()
  await page.evaluate(() => scrollTo(0, 0))
  await page.waitForTimeout(400)
  await last.evaluate((node: HTMLVideoElement) => node.scrollIntoView({ block: "center" }))
  await page.waitForTimeout(600)
  expect(await last.evaluate((node: HTMLVideoElement) => node.paused), `${client}@${width}: pause forgotten`)
  await page.context().close()
}

// With reduced motion a demo waits for the reader.
{
  const page = await open(1440, 900, "light", "#/windows")
  const video = page.locator("#panel-windows video").first()
  await video.evaluate((node: HTMLVideoElement) => node.scrollIntoView({ block: "center" }))
  await page.waitForTimeout(800)
  expect(await video.evaluate((node: HTMLVideoElement) => node.paused), "reduce: plays by itself")
  await page.locator("#panel-windows [data-play]").first().click()
  await page.waitForTimeout(800)
  expect(!(await video.evaluate((node: HTMLVideoElement) => node.paused)), "reduce: play button")
  await page.click('.nav a[href="#/changelog"]')
  await page.waitForTimeout(400)
  expect(await video.evaluate((node: HTMLVideoElement) => node.paused), "plays off the page")
  await page.context().close()
}

// Motion plays by default and not at all when the system asks for less of it.
for (const motion of ["no-preference", "reduce"] as const) {
  const page = await open(1440, 900, "light", "", motion)
  await page.click("[aria-controls=products]")
  await page.click("#products > li > button")
  await page.click('#products a[href="#/android"]')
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
// The progress bar names the sections on screen, fills as the reader goes down, and a name jumps to its section.
for (const [width, client] of [[390, "windows"], [1440, "windows"], [390, "android"], [1440, "android"]] as const) {
  const page = await open(width, 900, "light", `#/${client}`)
  const frame = () => page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const bar = () =>
    page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>(".progress")!
      const list = nav.querySelector("ol")!
      const items = Array.from(nav.querySelectorAll("button"))
      return {
        names: items.map((node) => node.textContent!.trim()),
        current: items.findIndex((node) => node.getAttribute("aria-current") === "true"),
        fill: parseFloat(getComputedStyle(list, "::after").width) / list.clientWidth,
      }
    })
  const heads = await page.evaluate((id: string) => Array.from(document.querySelectorAll<HTMLElement>(`#panel-${id} .part h2`)).map((node) => node.textContent!.trim()), client)
  const want = client === "windows" ? ["对话", "提供商", "拓展能力"] : ["设备管理", "对话"]
  expect(heads.join() === want.join(), `headings@${width} ${client}: ${heads.join()}`)
  const top = await bar()
  expect(top.names.join() === heads.join() && top.current === -1 && top.fill === 0, `top@${width} ${client}: ${JSON.stringify(top)}`)

  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  const fills: number[] = []
  for (let y = 0; y <= height + 120; y += 120) {
    await page.evaluate((top: number) => scrollTo(0, top), y)
    await frame()
    fills.push((await bar()).fill)
  }
  expect(fills.every((value, index) => index === 0 || value >= fills[index - 1] - 0.001), `fill goes back@${width} ${client}: ${fills.join(" ")}`)
  expect(fills[fills.length - 1] >= 0.999, `not full at the bottom@${width} ${client}: ${fills[fills.length - 1]}`)

  for (const [index, name] of heads.entries()) {
    await page.locator(".progress button", { hasText: name }).click()
    await frame()
    const place = await page.evaluate(
      ({ id, index }: { id: string; index: number }) => {
        const title = document.querySelectorAll<HTMLElement>(`#panel-${id} .part h2`)[index]
        return title.getBoundingClientRect().top - document.querySelector(".header")!.getBoundingClientRect().bottom
      },
      { id: client, index },
    )
    const state = await bar()
    expect(place >= -1 && place <= 40 && state.current === index, `jump@${width} ${client} ${name}: gap ${place} current ${state.current}`)
  }

  if (client === "android") {
    const gap = await page.evaluate(() => {
      const [first, second] = Array.from(document.querySelectorAll<HTMLElement>("#panel-android .part")).map((node) => node.getBoundingClientRect())
      return second.top - first.bottom
    })
    expect(gap >= 0, `android stacks@${width}: second section starts ${gap}px above the first ends`)
  }
  const seams = await page.evaluate(() => ({
    header: getComputedStyle(document.querySelector(".header")!).borderBottomWidth,
    footer: getComputedStyle(document.querySelector(".footer")!).borderTopWidth,
    parts: Array.from(document.querySelectorAll(".part")).map((node) => getComputedStyle(node).backgroundColor).filter((color) => color !== "rgba(0, 0, 0, 0)"),
  }))
  expect(seams.header === "0px" && seams.footer === "0px" && seams.parts.length === 0, `seams@${width} ${client}: ${JSON.stringify(seams)}`)
  await page.context().close()
}

{
  const page = await open(1440, 900, "light", "#/changelog")
  expect(!(await page.locator(".progress").isVisible()), "progress shows on the changelog")
  await page.context().close()
}

await browser.close()
console.log(problems.length ? problems.join("\n") : "all checks passed")
process.exit(problems.length ? 1 : 0)
