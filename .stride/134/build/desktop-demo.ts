// Starts an extracted release of the desktop app in a throwaway home and seeds sample conversations for the site's screenshot.
// Usage: bun .stride/134/build/desktop-demo.ts <dir holding BlackBean.exe> <new home outside the checkout>
import { spawn } from "node:child_process"
import { mkdir } from "node:fs/promises"
import { existsSync } from "node:fs"
import path from "node:path"

const [app, home] = process.argv.slice(2).map((item) => path.resolve(item))
if (!app || !home || existsSync(home)) throw new Error("Pass the app folder and a home folder that does not exist yet")

// Nothing inherited may point the app at the installed copy, its service or a real profile.
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) =>
        !/^(HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMDATA|TEMP|TMP|PATH$|OPENCODE_|ELECTRON_|XDG_)|TOKEN|PASSWORD|SECRET|API_KEY/i.test(key),
    ),
  ),
  PATH: path.join(process.env.SystemRoot!, "System32"),
  HOME: home,
  USERPROFILE: home,
  APPDATA: path.join(home, "roaming"),
  LOCALAPPDATA: path.join(home, "local"),
  ProgramData: path.join(home, "programdata"),
  TEMP: path.join(home, "temp"),
  TMP: path.join(home, "temp"),
  XDG_STATE_HOME: path.join(home, "state"),
  XDG_DATA_HOME: path.join(home, "data"),
  XDG_CONFIG_HOME: path.join(home, "config"),
  XDG_CACHE_HOME: path.join(home, "cache"),
  OPENCODE_DESKTOP_TEST_ROOT: home,
  OPENCODE_DISABLE_PROJECT_CONFIG: "1",
}

// The same sample conversations the phone screenshot shows.
const project = "产品设计"
const titles = ["讨论首页布局", "整理项目进度"]
await Promise.all(["desktop", "temp", project].map((name) => mkdir(path.join(home, name), { recursive: true })))
await Bun.write(
  path.join(home, "desktop/opencode.settings"),
  JSON.stringify({ firstLaunchOnboardingComplete: true, backgroundNoticeShown: true, windowIds: ["blackbean"] }),
)
await Bun.write(path.join(home, "desktop/window-state-blackbean.json"), JSON.stringify({ x: 80, y: 60, width: 1280, height: 800 }))

// A covered window stops painting and GPU surfaces come out blank in a still, so both are switched off.
const switches = ["--disable-gpu", "--disable-features=CalculateNativeWinOcclusion"]
const child = spawn(path.join(app, "BlackBean.exe"), switches, { cwd: home, env, detached: true, stdio: "ignore" })
child.unref()

const file = path.join(home, "state/opencode/service.json")
const deadline = Date.now() + 90_000
while (!existsSync(file)) {
  if (child.exitCode !== null || Date.now() > deadline) throw new Error("The background service did not register")
  await Bun.sleep(200)
}
const service: { url: string; password: string } = await Bun.file(file).json()

async function post(route: string, body: object) {
  const response = await fetch(new URL(route, service.url), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Basic ${btoa(`opencode:${service.password}`)}` },
    body: JSON.stringify(body),
  }).catch(() => undefined)
  if (response?.ok) return
  if (Date.now() > deadline) throw new Error(`${route}: ${response?.status} ${await response?.text()}`)
  await Bun.sleep(300)
  return post(route, body)
}

for (const title of titles) await post("/api/session", { title, location: { directory: path.join(home, project) } })

console.log(`app pid ${child.pid}, home ${home}`)
process.exit(0)
