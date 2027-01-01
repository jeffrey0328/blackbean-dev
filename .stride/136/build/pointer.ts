// The pointer drawn over a demo, and the steady repaint that keeps frames coming while nothing else moves.
import path from "node:path"
import { homedir } from "node:os"
import { pathToFileURL } from "node:url"

const overlay: {
  installOverlay(page: unknown): Promise<void>
  glide(page: unknown, locator: unknown, options?: { steps?: number; settle?: number }): Promise<{ x: number; y: number; width: number; height: number }>
  sleep(ms: number): Promise<void>
} = await import(pathToFileURL(path.join(homedir(), ".blackbean/skills/jeffrey-agent-toolbox-skill/scripts/demo_overlay.mjs")).href)

export const sleep = overlay.sleep

export async function prepare(page: any, finger = false) {
  if (await page.evaluate(() => !!document.getElementById("demo-cursor"))) return
  await overlay.installOverlay(page)
  await page.evaluate((touch: boolean) => {
    document.getElementById("demo-caption")?.remove()
    const beat = document.body.appendChild(document.createElement("div"))
    beat.style.cssText = "position:fixed;right:0;bottom:0;width:2px;height:2px;z-index:2147483647;pointer-events:none;background:#888"
    beat.animate([{ opacity: 0.01 }, { opacity: 0.03 }], { duration: 400, iterations: Infinity, direction: "alternate" })
    if (!touch) return
    const cursor = document.getElementById("demo-cursor")!
    cursor.innerHTML = ""
    cursor.style.cssText += ";width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;background:rgba(20,20,20,.22);border:2px solid rgba(255,255,255,.8)"
  }, finger)
}

export async function press(page: any, locator: any, after = 700) {
  const box = await overlay.glide(page, locator, { steps: 24, settle: 180 })
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await sleep(after)
}

export async function type(page: any, text: string, after = 400) {
  await page.keyboard.type(text, { delay: 60 })
  await sleep(after)
}
