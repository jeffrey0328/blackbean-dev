// The built desktop app in an isolated home, with a scripted local model. Runs until the app closes.
// Usage: bun .stride/139/build/demo-world.ts <work dir> <new home outside the checkout>
import { $ } from "bun"
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import path from "node:path"

const root = path.resolve(import.meta.dir, "../../..")
const [work, home] = process.argv.slice(2).map((item) => path.resolve(item))
if (!work || !home || existsSync(home)) throw new Error("Pass the work folder and a home folder that does not exist yet")

// Nothing inherited may point anything here at the installed app, its service or a real profile.
const inherited = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !/^(HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMDATA|TEMP|TMP|PATH$|OPENCODE_|ELECTRON_|XDG_)|TOKEN|PASSWORD|SECRET|API_KEY/i.test(
        key,
      ),
  ),
)
const env = {
  ...inherited,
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
  OPENCODE_DISABLE_PROJECT_CONFIG: "1",
  OPENCODE_DESKTOP_TEST_ROOT: home,
  OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT: "9633",
}

const project = path.join(home, "产品设计")
const other = path.join(home, "发布工具")
const model = spawn(process.execPath, [path.join(import.meta.dir, "demo-model.ts"), other], { stdio: "ignore" })

await Promise.all(["temp", "desktop", "config/opencode"].map((name) => mkdir(path.join(home, name), { recursive: true })))
for (const folder of [project, other]) {
  await mkdir(folder, { recursive: true })
  // Identical first commits would give both repositories one project identity.
  await Bun.write(path.join(folder, "说明.md"), `# ${path.basename(folder)}\n`)
  await $`git init -q && git add . && git -c user.name=demo -c user.email=demo@example.invalid commit -qm 初版`.cwd(folder)
}
const variants = [{ id: "low" }, { id: "medium" }, { id: "high" }]
await Bun.write(
  path.join(home, "config/opencode/opencode.json"),
  JSON.stringify({
    model: "demo/demo",
    permissions: [{ action: "external_directory", resource: "*", effect: "allow" }],
    providers: {
      demo: {
        name: "示例",
        package: "@opencode/ai/providers/openai-compatible",
        settings: { baseURL: "http://127.0.0.1:9634/v1", apiKey: "demo" },
        models: { demo: { name: "示例模型", variants }, pro: { name: "示例推理模型", variants } },
      },
    },
    experimental: { model_list: { demo: { demo: {}, pro: {} } } },
  }),
)
await Bun.write(
  path.join(home, "desktop/opencode.settings"),
  JSON.stringify({ firstLaunchOnboardingComplete: true, backgroundNoticeShown: true, windowIds: ["blackbean"] }),
)
await Bun.write(path.join(home, "desktop/window-state-blackbean.json"), JSON.stringify({ x: 40, y: 40, width: 1100, height: 760 }))

// A covered window stops painting, which would freeze the recording.
const app = spawn(
  path.join(work, "electron/electron.exe"),
  [
    path.join(root, "packages/desktop"),
    "--disable-features=CalculateNativeWinOcclusion",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--force-device-scale-factor=1.5",
  ],
  { cwd: home, env, stdio: "ignore" },
)

const registration = path.join(home, "state/opencode/service.json")
const deadline = Date.now() + 120_000
while (!existsSync(registration)) {
  if (app.exitCode !== null || Date.now() > deadline) throw new Error("The background service did not register")
  await Bun.sleep(200)
}
const local: { url: string; password: string } = await Bun.file(registration).json()

async function post(route: string, body: object): Promise<any> {
  const response = await fetch(new URL(route, local.url), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Basic ${btoa(`opencode:${local.password}`)}` },
    body: JSON.stringify(body),
  }).catch(() => undefined)
  if (response?.ok) return response.json()
  if (Date.now() > deadline) throw new Error(`${route}: ${response?.status} ${await response?.text()}`)
  await Bun.sleep(300)
  return post(route, body)
}

await post("/api/session", { title: "安排本周发布", location: { directory: project } })

console.log(`ready: app pid ${app.pid}, model pid ${model.pid}`)
app.on("exit", () => {
  model.kill()
  process.exit(0)
})
