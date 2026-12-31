// Runs the released desktop app in a throwaway home with sample data and the scripted model, until stopped.
// Usage: bun .stride/134/build/desktop-demo.ts <work dir> <new home outside the checkout>
// <work dir> holds electron/ (the plain Electron of the same version) and appdir/ (the release's app.asar, unpacked,
// with its CLI under resources/). Plain Electron counts as a development launch, which is what opens a debugging port
// for the recorder; the code that runs is the release's.
import { $ } from "bun"
import { spawn } from "node:child_process"
import { mkdir } from "node:fs/promises"
import { existsSync } from "node:fs"
import path from "node:path"
import { serveModel } from "./demo-model"

const [work, home] = process.argv.slice(2).map((item) => path.resolve(item))
if (!work || !home || existsSync(home)) throw new Error("Pass the work folder and a home folder that does not exist yet")

// Nothing inherited may point the app at the installed copy, its service or a real profile.
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) =>
        !/^(HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMDATA|TEMP|TMP|PATH$|OPENCODE_|ELECTRON_|XDG_)|TOKEN|PASSWORD|SECRET|API_KEY/i.test(key),
    ),
  ),
  PATH: [path.join(process.env.SystemRoot!, "System32"), path.dirname(Bun.which("git")!)].join(";"),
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
  OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT: "9533",
}

const project = path.join(home, "产品设计")
await Promise.all(["desktop", "temp", "config/opencode", "产品设计"].map((name) => mkdir(path.join(home, name), { recursive: true })))
await Bun.write(
  path.join(project, "index.html"),
  '<main>\n  <h1>黑豆</h1>\n  <p>一个人工智能编程助手应用。</p>\n</main>\n',
)
await $`git init -q && git add . && git -c user.name=demo -c user.email=demo@example.invalid commit -qm start`.cwd(project)
await Bun.write(
  path.join(home, "config/opencode/opencode.json"),
  JSON.stringify({
    model: "demo/demo",
    providers: {
      demo: {
        name: "示例",
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL: "http://127.0.0.1:9534/v1", apiKey: "demo" },
        models: { demo: { name: "示例模型" } },
      },
    },
    experimental: { model_list: { demo: { demo: {} } } },
  }),
)
await Bun.write(
  path.join(home, "desktop/opencode.settings"),
  JSON.stringify({ firstLaunchOnboardingComplete: true, backgroundNoticeShown: true, windowIds: ["blackbean"] }),
)
await Bun.write(path.join(home, "desktop/window-state-blackbean.json"), JSON.stringify({ x: 80, y: 60, width: 1100, height: 700 }))

serveModel(9534, project)
// A covered window stops painting, which would freeze the recording.
const child = spawn(
  path.join(work, "electron/electron.exe"),
  [path.join(work, "appdir"), "--disable-features=CalculateNativeWinOcclusion"],
  { cwd: home, env, stdio: "ignore" },
)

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

for (const title of ["讨论首页布局", "整理项目进度"]) await post("/api/session", { title, location: { directory: project } })

console.log(`ready: app pid ${child.pid}, home ${home}`)
child.on("exit", () => process.exit(0))
