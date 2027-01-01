// Measures and captures the desktop question card and private input card in the running demo world, light and dark.
// Usage: bun .stride/136/build/shots-desktop.ts <out dir>
// Each theme runs the same flow in a new conversation: question card, then the private input card filled in.
import path from "node:path"
import { createRequire } from "node:module"
import { mkdir, writeFile } from "node:fs/promises"
import { prepare, press, sleep, type } from "./pointer"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const [out] = process.argv.slice(2)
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

// Geometry of the dock the cards sit in: the card, its first line, its footer button and the composer below it.
async function measure(label: string) {
  return page.evaluate((name: string) => {
    const dock = document.querySelector<HTMLElement>('[data-component="session-composer-dock"]')
    const card = dock?.querySelector<HTMLElement>('[data-component="dock-prompt"]')
    const box = (element: Element | null | undefined) => {
      if (!(element instanceof HTMLElement)) return undefined
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        right: rect.right,
        bottom: rect.bottom,
        radius: style.borderTopLeftRadius,
        padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].join(" "),
        border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
        shadow: style.boxShadow,
        font: `${style.fontSize} / ${style.lineHeight} / ${style.fontWeight}`,
      }
    }
    const firstLine = card?.querySelector('[data-slot="question-text"]')
    const advance = card?.querySelector('[data-slot="windows-question-advance"]')
    const editor = document.querySelector('[data-component="composer-editor"]')
    const rect = (element: Element | null | undefined) => (element ? element.getBoundingClientRect() : undefined)
    const cardRect = rect(card)
    const editorRect = rect(editor)
    const advanceRect = rect(advance)
    return {
      label: name,
      card: box(card),
      firstLine: box(firstLine),
      advance: box(advance),
      editor: box(editor),
      gapCardToEditor: cardRect && editorRect ? editorRect.top - cardRect.bottom : undefined,
      advanceInsetRight: cardRect && advanceRect ? cardRect.right - advanceRect.right : undefined,
      advanceInsetBottom: cardRect && advanceRect ? cardRect.bottom - advanceRect.bottom : undefined,
      editorInert: !!editor?.closest("[inert]"),
    }
  }, label)
}

async function run(theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme })
  await fresh()
  await ask("帮我整理发布说明")
  await page.getByRole("option", { name: /普通用户/ }).waitFor()
  await sleep(1200)
  const question = await measure(`${theme}-question`)
  await prepare(page)
  const dock = page.locator('[data-component="session-composer-dock"]')
  await dock.screenshot({ path: path.join(out, `${theme}-question.png`) })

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
  await sleep(1000)
  await press(page, page.locator("input[type=password]"), 300)
  await type(page, "Sample-Pass-2026", 1200)
  const secret = await measure(`${theme}-secret`)
  await prepare(page)
  await dock.screenshot({ path: path.join(out, `${theme}-secret.png`) })
  return [question, secret]
}

// A window that opened before the sample conversations existed has not listed their project yet.
if (!(await page.getByRole("button", { name: "新建会话" }).count())) {
  await page.reload()
  await sleep(6000)
}

const result = [...(await run("light")), ...(await run("dark"))]
await writeFile(path.join(out, "measure.json"), JSON.stringify(result, null, 2))
console.log(JSON.stringify(result, null, 2))
await browser.close()
process.exit(0)
