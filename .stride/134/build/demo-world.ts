// Everything the demos run against, kept alive until stopped: the scripted model, the desktop app of the release, a
// second "computer" (another background service) and a stand-in for the phone relay.
// Usage: bun .stride/134/build/demo-world.ts <work dir> <new home outside the checkout>
// <work dir> holds electron/ (the plain Electron of the app's version), appdir/ (the release's app.asar, unpacked,
// with its CLI under resources/), work-orders/ (demo-extension/build.ts) and phone/ (.stride/29/build.mjs, relay mode).
// Plain Electron counts as a development launch, which is what opens a debugging port for the recorder; the code that
// runs is the release's.
import { $ } from "bun"
import { spawn } from "node:child_process"
import { copyFile, mkdir } from "node:fs/promises"
import { existsSync } from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dir, "../../..")
const [work, home] = process.argv.slice(2).map((item) => path.resolve(item))
if (!work || !home || existsSync(home)) throw new Error("Pass the work folder and a home folder that does not exist yet")

// Nothing inherited may point anything here at the installed app, its service or a real profile.
const inherited = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !/^(HOME|USERPROFILE|APPDATA|LOCALAPPDATA|PROGRAMDATA|TEMP|TMP|PATH$|OPENCODE_|ELECTRON_|XDG_)|TOKEN|PASSWORD|SECRET|API_KEY/i.test(key),
  ),
)
const environment = (base: string) => ({
  ...inherited,
  PATH: [path.join(process.env.SystemRoot!, "System32"), path.dirname(Bun.which("git")!)].join(";"),
  HOME: base,
  USERPROFILE: base,
  APPDATA: path.join(base, "roaming"),
  LOCALAPPDATA: path.join(base, "local"),
  ProgramData: path.join(base, "programdata"),
  TEMP: path.join(base, "temp"),
  TMP: path.join(base, "temp"),
  XDG_STATE_HOME: path.join(base, "state"),
  XDG_DATA_HOME: path.join(base, "data"),
  XDG_CONFIG_HOME: path.join(base, "config"),
  XDG_CACHE_HOME: path.join(base, "cache"),
  OPENCODE_DISABLE_PROJECT_CONFIG: "1",
})

const second = path.join(home, "second")
const project = path.join(home, "产品设计")
const other = path.join(second, "发布工具")
const model = spawn(process.execPath, [path.join(import.meta.dir, "demo-model.ts"), home, work], { stdio: "ignore" })

for (const [base, folder] of [[home, project], [second, other]]) {
  await Promise.all(["temp", "desktop", "config/opencode"].map((name) => mkdir(path.join(base, name), { recursive: true })))
  await mkdir(folder, { recursive: true })
  await Bun.write(path.join(folder, "index.html"), "<main>\n  <h1>黑豆</h1>\n  <p>一个人工智能编程助手应用。</p>\n</main>\n")
  await $`git init -q && git add . && git -c user.name=demo -c user.email=demo@example.invalid commit -qm ${"首页初版"}`.cwd(folder)
  await Bun.write(
    path.join(base, "config/opencode/opencode.json"),
    JSON.stringify({
      model: "demo/demo",
      permissions: [
        { action: "shell", resource: "*", effect: "ask" },
        { action: "external_directory", resource: "*", effect: "allow" },
      ],
      providers: {
        demo: {
          name: "示例",
          package: "@opencode/ai/providers/openai-compatible",
          settings: { baseURL: "http://127.0.0.1:9534/v1", apiKey: "demo" },
          // Subagents must name a thinking level, so the model needs one to name.
          models: { demo: { name: "示例模型", variants: [{ id: "medium" }] } },
        },
      },
      experimental: { model_list: { demo: { demo: {} } } },
    }),
  )
}
await Bun.write(
  path.join(home, "desktop/opencode.settings"),
  JSON.stringify({ firstLaunchOnboardingComplete: true, backgroundNoticeShown: true, windowIds: ["blackbean"] }),
)
await Bun.write(path.join(home, "desktop/window-state-blackbean.json"), JSON.stringify({ x: 40, y: 40, width: 1100, height: 760 }))

const cli = path.join(work, "appdir/resources/opencode-cli.exe")
const study = spawn(cli, ["serve", "--hostname", "127.0.0.1", "--port", "9540"], {
  cwd: second,
  env: { ...environment(second), OPENCODE_PASSWORD: "demo" },
  stdio: "ignore",
})
// A covered window stops painting, which would freeze the recording.
const app = spawn(
  path.join(work, "electron/electron.exe"),
  [
    path.join(work, "appdir"),
    "--disable-features=CalculateNativeWinOcclusion",
    "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding",
    "--force-device-scale-factor=1.5",
  ],
  { cwd: home, env: { ...environment(home), OPENCODE_DESKTOP_TEST_ROOT: home, OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT: "9533" }, stdio: "ignore" },
)

const registration = path.join(home, "state/opencode/service.json")
const deadline = Date.now() + 90_000
while (!existsSync(registration)) {
  if (app.exitCode !== null || Date.now() > deadline) throw new Error("The background service did not register")
  await Bun.sleep(200)
}
const local: { url: string; password: string } = await Bun.file(registration).json()
const computers = {
  demo: { name: "工作电脑", url: local.url, password: local.password },
  study: { name: "书房电脑", url: "http://127.0.0.1:9540", password: "demo" },
}

async function post(computer: keyof typeof computers, route: string, body: object): Promise<any> {
  const target = computers[computer]
  const response = await fetch(new URL(route, target.url), {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Basic ${btoa(`opencode:${target.password}`)}` },
    body: JSON.stringify(body),
  }).catch(() => undefined)
  if (response?.ok) return response.json()
  if (Date.now() > deadline) throw new Error(`${route}: ${response?.status} ${await response?.text()}`)
  await Bun.sleep(300)
  return post(computer, route, body)
}

for (const title of ["讨论首页布局", "整理项目进度"]) await post("demo", "/api/session", { title, location: { directory: project } })
await post("study", "/api/session", { title: "检查安装说明", location: { directory: other } })
const list = await post("study", "/api/session", { title: "整理发布清单", location: { directory: other } })
// The one the demos open has something in it.
await post("study", `/api/session/${list.data.id}/prompt`, { text: "发布前要做什么" })

const phone = path.join(work, "phone")
await copyFile(path.join(root, "packages/app/public/assets/Inter.ttf"), path.join(phone, "blackbean/assets/Inter.ttf"))
const index = (await Bun.file(path.join(phone, "blackbean/index.html")).text()).replace(
  "<head>",
  `<head><script>localStorage.setItem("opencode.global.dat:language", '{"locale":"zh"}')</script>`,
)

// Stands in for the relay: which computers the phone has paired, the pairing handshake, and each computer's API.
const paired = new Set<string>(["demo", "study"])
let requested = 0
Bun.serve({
  port: 9550,
  hostname: "127.0.0.1",
  idleTimeout: 0,
  async fetch(request) {
    const url = new URL(request.url)
    if (url.pathname === "/control/paired") {
      paired.clear()
      url.searchParams.get("ids")?.split(",").filter(Boolean).forEach((id) => paired.add(id))
      return new Response(null, { status: 204 })
    }
    if (url.pathname === "/opencode/hub/devices")
      return Response.json(
        Object.entries(computers).filter(([id]) => paired.has(id)).map(([id, item]) => ({ id, name: item.name, online: true })),
      )
    if (url.pathname === "/opencode/hub/pair") {
      requested = Date.now()
      return Response.json({ id: "request", expires_in: 120 }, { status: 202 })
    }
    if (url.pathname === "/opencode/hub/pair/request") {
      // The computer "confirms" a moment after the phone asks.
      if (Date.now() - requested < 2500) return new Response(null, { status: 202 })
      paired.add("demo")
      return new Response(null, { status: 204 })
    }
    const id = url.pathname.match(/\/hub\/d\/([^/]+)\/api\//)?.[1] as keyof typeof computers | undefined
    if (id) {
      const headers = new Headers(request.headers)
      headers.set("authorization", `Basic ${btoa(`opencode:${computers[id].password}`)}`)
      headers.delete("host")
      headers.delete("origin")
      // A compressed event stream would sit in the decompressor instead of reaching the page as it happens.
      headers.set("accept-encoding", "identity")
      const response = await fetch(new URL(url.pathname.slice(url.pathname.indexOf("/api/")) + url.search, computers[id].url), {
        method: request.method,
        headers,
        body: request.body,
      })
      const passed = new Headers(response.headers)
      passed.delete("content-encoding")
      passed.delete("content-length")
      if (!passed.get("content-type")?.includes("text/event-stream"))
        return new Response(response.body, { status: response.status, headers: passed })
      // Written chunk by chunk and flushed, so live events are not held back.
      return new Response(
        new ReadableStream({
          type: "direct",
          async pull(controller) {
            for await (const chunk of response.body!) {
              controller.write(chunk)
              await controller.flush()
            }
          },
        }),
        { status: response.status, headers: passed },
      )
    }
    const file = Bun.file(path.join(phone, url.pathname))
    if (url.pathname.startsWith("/blackbean/") && !url.pathname.endsWith("/") && (await file.exists())) return new Response(file)
    return new Response(index, { headers: { "content-type": "text/html; charset=utf-8" } })
  },
})

console.log(`ready: app pid ${app.pid}, second computer pid ${study.pid}, home ${home}`)
app.on("exit", () => {
  study.kill()
  model.kill()
  process.exit(0)
})
