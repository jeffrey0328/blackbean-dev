// With the demo app running: the new-tab shortcut in the side panel opens the same chooser page.
// Usage: bun .stride/140/build/shortcut.ts <out png>
import path from "node:path"
import { createRequire } from "node:module"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const browser = await chromium.connectOverCDP("http://127.0.0.1:9633", { noDefaults: true })
const page = browser
  .contexts()
  .flatMap((context: any) => context.pages())
  .find((item: any) => item.url().startsWith("oc://renderer"))
page.setDefaultTimeout(15_000)
await page.keyboard.press("Escape")
await page.getByText("安排本周发布", { exact: true }).first().click()
const tabs = page.locator('[data-pane-strip="side"] [role="tab"]')
await tabs.first().waitFor()
const before = await tabs.allInnerTexts()
await page.locator('[data-pane-strip="side"] [role="tab"]', { hasText: "统计" }).click()
await page.keyboard.press("Control+t")
await page.locator(".workspace-chooser").waitFor()
console.log(JSON.stringify({ before, after: await tabs.allInnerTexts() }))
await page.screenshot({ path: path.resolve(process.argv[2]!) })
await browser.close()
process.exit(0)
