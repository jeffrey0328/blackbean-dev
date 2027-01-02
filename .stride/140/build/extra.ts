// With a fresh demo app running: screenshots for the checks the recording does not show.
// Usage: bun .stride/140/build/extra.ts <out dir>
import path from "node:path"
import { mkdir } from "node:fs/promises"
import { createRequire } from "node:module"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const out = path.resolve(process.argv[2]!)
await mkdir(out, { recursive: true })
const browser = await chromium.connectOverCDP("http://127.0.0.1:9633", { noDefaults: true })
const page = browser
  .contexts()
  .flatMap((context: any) => context.pages())
  .find((item: any) => item.url().startsWith("oc://renderer"))
page.setDefaultTimeout(20_000)
await page.reload()
await page.getByText("安排本周发布", { exact: true }).first().click()

const shot = async (name: string) => {
  await Bun.sleep(1500)
  await page.screenshot({ path: path.join(out, `${name}.png`) })
  console.log(name)
}
const chooser = page.locator(".workspace-chooser")
const plus = page.locator('[data-pane-strip="side"] .sticky button').first()
const web = async () => {
  await chooser.getByRole("button", { name: "网页", exact: true }).click()
  await page.getByPlaceholder("搜索或输入网址").last().waitFor()
}

// Opens the side panel on the new page, or adds a new page when the panel is already open.
const newPage = async () => {
  await Bun.sleep(1500)
  if (await plus.isVisible()) await plus.click()
  else await page.locator('[data-slot="session-workspace-toggle"] button').first().click()
}
await newPage()
await web()
await page.getByPlaceholder("搜索或输入网址").last().fill("http://127.0.0.1:9634/help")
await page.keyboard.press("Enter")
await page.locator('[data-pane-strip="side"] [role="tab"]', { hasText: "使用帮助" }).waitFor()
// Pages opened in this conversation list under it; another conversation lists them as recent visits.
await page.getByText("检查安装说明", { exact: true }).first().click()
await page.getByText("检查一下安装步骤", { exact: true }).waitFor()
await newPage()
await web()
await page.getByText("最近", { exact: true }).waitFor()
await shot("web-blank-recent")
await page.getByRole("button", { name: /使用帮助/ }).last().click()
await page.locator('[data-pane-strip="side"] [role="tab"]', { hasText: "使用帮助" }).first().waitFor()
await shot("web-recent-open")

await page.locator(".conversation-sidebar button.conversation-action", { hasText: "对话统计" }).click()
await page.locator(".oc-stats-table").waitFor()
for (const [name, label] of [
  ["page-messages", "全部逐条明细"],
  ["page-models", "按模型汇总"],
  ["page-providers", "按提供商汇总"],
] as const) {
  await page.locator("button.oc-stats-segment-option", { hasText: label }).click()
  await shot(name)
}
await browser.close()
process.exit(0)
