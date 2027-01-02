// The built desktop app in an isolated home, with a scripted local model behind two providers and two short
// conversations already held. No external plugin is installed. Runs until the app closes.
// Usage: bun .stride/140/build/demo-world.ts <work dir> <new home outside the checkout>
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
const model = spawn(process.execPath, [path.join(import.meta.dir, "demo-model.ts"), project], { stdio: "ignore" })

await Promise.all(["temp", "desktop", "config/opencode"].map((name) => mkdir(path.join(home, name), { recursive: true })))
await mkdir(project, { recursive: true })
await Bun.write(path.join(project, "说明.md"), "# 说明\n")
await Bun.write(path.join(project, "清单.md"), "# 清单\n")
await $`git init -q && git add . && git -c user.name=demo -c user.email=demo@example.invalid commit -qm 初版`.cwd(project).quiet()

const provider = (name: string, id: string, title: string) => ({
  name,
  package: "@opencode/ai/providers/openai-compatible",
  settings: { baseURL: "http://127.0.0.1:9634/v1", apiKey: "demo" },
  models: { [id]: { name: title } },
})
await Bun.write(
  path.join(home, "config/opencode/opencode.json"),
  JSON.stringify({
    model: "demo/demo",
    permissions: [{ action: "external_directory", resource: "*", effect: "allow" }],
    providers: { demo: provider("示例云", "demo", "示例模型"), backup: provider("备用服务", "pro", "示例推理模型") },
    experimental: { model_list: { demo: { demo: {} }, backup: { pro: {} } } },
  }),
)
await Bun.write(
  path.join(home, "desktop/opencode.settings"),
  JSON.stringify({ firstLaunchOnboardingComplete: true, backgroundNoticeShown: true, windowIds: ["blackbean"] }),
)
await Bun.write(path.join(home, "desktop/window-state-blackbean.json"), JSON.stringify({ x: 40, y: 40, width: 1200, height: 780 }))

// A covered window stops painting, which would freeze the recording.
const app = spawn(
  path.join(work, "electron/electron.exe"),
  [
    path.join(root, "packages/desktop"),
    "--disable-features=CalculateNativeWinOcclusion",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--force-device-scale-factor=1.25",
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
const headers = { "content-type": "application/json", authorization: `Basic ${btoa(`opencode:${local.password}`)}` }

async function call(route: string, body?: object): Promise<any> {
  const response = await fetch(new URL(route, local.url), {
    method: body ? "POST" : "GET",
    headers,
    body: body && JSON.stringify(body),
  }).catch(() => undefined)
  if (response?.ok) return response.status === 204 ? undefined : response.json()
  if (Date.now() > deadline) throw new Error(`${route}: ${response?.status} ${await response?.text()}`)
  await Bun.sleep(300)
  return call(route, body)
}

async function conversation(title: string, model: { providerID: string; id: string }, messages: string[]) {
  const session = (await call("/api/session", { title, model, location: { directory: project } })).data
  for (const text of messages) {
    await call(`/api/session/${session.id}/prompt`, { text })
    await call(`/api/experimental/session/${session.id}/wait`, {})
  }
}

// The first request of a fresh service reads its reply in one go, so it is spent on the tool-reading conversation.
await conversation("安排本周发布", { providerID: "demo", id: "demo" }, ["整理发布清单", "写一段发布说明"])
await conversation("检查安装说明", { providerID: "backup", id: "pro" }, ["检查一下安装步骤"])

console.log(`ready: app pid ${app.pid}, model pid ${model.pid}`)
app.on("exit", () => {
  model.kill()
  process.exit(0)
})
