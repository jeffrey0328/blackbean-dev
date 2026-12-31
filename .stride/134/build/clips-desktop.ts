// Records the desktop feature clips from the running demo world, 60 frames a second, window capture only.
// Usage: bun .stride/134/build/clips-desktop.ts <window handle> <raw out dir> <clip>...   with FFMPEG set.
// Clips build on each other (the second computer, the installed extension), so record them in the order listed.
import path from "node:path"
import { createRequire } from "node:module"
import { mkdir } from "node:fs/promises"
import { prepare, press, sleep, type } from "./pointer"

const root = path.resolve(import.meta.dir, "../../..")
const { chromium } = createRequire(path.join(root, "packages/app/package.json"))("@playwright/test")
const [handle, out, ...names] = process.argv.slice(2)
await mkdir(out, { recursive: true })

const browser = await chromium.connectOverCDP("http://127.0.0.1:9533", { noDefaults: true })
const page = browser.contexts().flatMap((context: { pages(): unknown[] }) => context.pages())[0]
page.setDefaultTimeout(20_000)

const prompt = () => page.getByLabel("提示词").last()
const button = (name: string) => page.getByRole("button", { name, exact: true })
const words = (value: string) => page.getByText(value, { exact: true })
const dialog = () => page.getByRole("dialog").last()
// Scrolled smoothly, so the viewer can follow where the form went.
async function reveal(target: any) {
  await target.evaluate((node: Element) => node.scrollIntoView({ behavior: "smooth", block: "center" }))
}
// A new conversation in the sample project, which is where every clip starts unless it says otherwise.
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
async function device(name: string) {
  await page.getByRole("button", { name: /切换设备/ }).click()
  await sleep(600)
  await words(name).last().click()
  await sleep(2000)
}

const clips: Record<string, { setup(): Promise<void>; act(): Promise<void> }> = {
  // From a conversation on this computer to one on another. Needs "conversation" recorded first, and a world where the
  // second computer has not been added yet: adding it happens off camera.
  switch: {
    async setup() {
      await button("首页").click()
      await sleep(1000)
      await words("更多").click()
      await words("连接电脑").click()
      await button("添加设备").click()
      await page.getByRole("menuitem", { name: "添加服务器" }).click()
      await words("使用密码").click()
      await page.locator("#dialog-server-url").fill("http://127.0.0.1:9540")
      await page.locator("#dialog-server-name").fill("书房电脑")
      await page.getByPlaceholder("密码").fill("demo")
      await page.getByRole("button", { name: "添加服务器", exact: true }).last().click()
      await sleep(2000)
      await page.keyboard.press("Escape")
      await sleep(700)
      await words("首页加下载按钮").first().click()
      await sleep(1500)
    },
    async act() {
      await sleep(600)
      await press(page, page.getByRole("button", { name: /切换设备/ }), 900)
      await press(page, words("书房电脑").last(), 1600)
      await press(page, words("整理发布清单").first(), 2400)
      await press(page, page.getByRole("button", { name: /切换设备/ }), 900)
      await press(page, words("本机").last(), 1600)
      await press(page, words("首页加下载按钮").first(), 1200)
    },
  },
  conversation: {
    async setup() {
      await device("本机").catch(() => {})
      await button("首页").click()
      await sleep(1000)
    },
    async act() {
      await press(page, page.getByRole("button", { name: "新建会话" }).first(), 900)
      await ask("给首页加一个下载按钮")
      await page.getByText("改动可以在右侧查看").waitFor()
      await sleep(900)
      await press(page, button("切换工作区"))
      await press(page, words("审查").last(), 2000)
    },
  },
  secret: {
    async setup() {
      await device("本机").catch(() => {})
      await fresh()
    },
    async act() {
      await ask("帮我登录测试服务器检查一下版本")
      await page.locator("input[type=password]").waitFor()
      await sleep(900)
      await press(page, page.locator("input[type=password]"), 200)
      await type(page, "Sample-Pass-2026", 900)
      await press(page, button("提交"))
      await page.getByText("密码收到了").waitFor()
    },
  },
  cards: {
    setup: fresh,
    async act() {
      await ask("帮我整理发布说明")
      await page.getByRole("option", { name: /普通用户/ }).waitFor()
      await sleep(900)
      await press(page, page.getByRole("option", { name: /普通用户/ }))
      await press(page, button("提交"))
      await page.getByRole("radio", { name: /允许一次/ }).waitFor()
      await sleep(1200)
      await press(page, page.getByRole("radio", { name: /允许一次/ }))
      await press(page, button("确认"))
      await page.getByText("按普通用户的口吻整理好了").waitFor()
    },
  },
  subagent: {
    setup: fresh,
    async act() {
      await ask("派一个子代理检查首页有没有错别字")
      await page.getByText("子代理查完了").waitFor({ timeout: 40_000 })
      await sleep(900)
      await press(page, words("检查首页错别字").last(), 2200)
    },
  },
  quote: {
    async setup() {
      await fresh()
      await prompt().click()
      await page.keyboard.type("首页可以怎么改")
      await page.keyboard.press("Enter")
      await page.getByText("手机上把截图放到按钮下面").waitFor()
      await sleep(2500)
    },
    async act() {
      const line = await page.getByText("把下载按钮放到第一屏。").boundingBox()
      await page.mouse.move(line.x + 1, line.y + line.height / 2, { steps: 24 })
      await sleep(200)
      await page.mouse.down()
      await page.mouse.move(line.x + line.width - 1, line.y + line.height / 2, { steps: 36 })
      await page.mouse.up()
      await sleep(900)
      await press(page, button("引用"), 800)
      await type(page, "先做这一条", 700)
      await page.keyboard.press("Enter")
      await sleep(900)
      await ask("就按我评论的来")
      await page.getByText("好的，先做这一条").waitFor()
    },
  },
  automation: {
    setup: fresh,
    async act() {
      await ask("每天 9 点帮我汇总今天的改动")
      await page.getByText("每天 9 点跑一次").waitFor()
      await sleep(900)
      await press(page, words("更多"))
      await press(page, words("自动化").last(), 1600)
      await press(page, button("立即运行"), 1200)
      await press(page, page.getByRole("button", { name: /^每天汇总改动/ }).last(), 2200)
    },
  },
  // A second connection for one provider. Recorded last: the sample provider serves other models afterwards.
  provider: {
    async setup() {
      await button("首页").click()
      await sleep(1000)
      await words("更多").click()
      await words("设置").last().click()
      await words("提供商与模型").first().click()
      await dialog().getByText("示例", { exact: true }).click()
      await button("添加连接").click()
      await dialog().getByPlaceholder("例如：我的服务").fill("官方线路")
      await dialog().getByPlaceholder("https://api.example.com/v1").fill("http://127.0.0.1:9534/v1")
      await dialog().getByPlaceholder("API 密钥").fill("sample-key-main")
      await dialog().getByRole("button", { name: "获取模型" }).click()
      await dialog().getByText("sample-pro", { exact: true }).first().click()
      await dialog().getByRole("button", { name: "填入选中" }).click()
      await sleep(800)
      await dialog().getByRole("button", { name: "添加", exact: true }).click()
      await sleep(3000)
    },
    async act() {
      await press(page, button("添加连接"), 900)
      // The form arrives with the provider's own name and address filled in; type over them.
      await press(page, page.getByPlaceholder("例如：我的服务"), 100)
      await page.keyboard.press("Control+a")
      await type(page, "备用线路", 200)
      await press(page, page.getByPlaceholder("https://api.example.com/v1"), 100)
      await page.keyboard.press("Control+a")
      await type(page, "http://127.0.0.1:9534/relay/v1", 100)
      await press(page, page.getByPlaceholder("API 密钥"), 100)
      await type(page, "sample-key-relay", 200)
      await press(page, button("获取模型"), 1400)
      for (const model of ["claude-sonnet-4-5", "gpt-5"]) await press(page, words(model).last(), 300)
      await press(page, button("填入选中"), 2200)
      // Each model keeps its own limits and thinking levels: change the second one only.
      await reveal(dialog().getByLabel("gpt-5 的最大上下文").first())
      await sleep(1200)
      // The marks under the slider are not clickable themselves: click the track above the 128K one.
      const mark = (await dialog().getByText("128K", { exact: true }).last().boundingBox())!
      const track = (await dialog().locator("input[type=range]").last().boundingBox())!
      await page.mouse.move(mark.x + mark.width / 2, track.y + track.height / 2, { steps: 30 })
      await sleep(200)
      await page.mouse.down()
      await page.mouse.up()
      await sleep(1100)
      await press(page, dialog().getByText("超高", { exact: true }).last(), 1400)
      await press(page, dialog().getByRole("button", { name: "添加", exact: true }), 2600)
      await press(page, words("官方线路").last(), 1600)
      await press(page, words("备用线路").last(), 1800)
    },
  },
  extension: {
    async setup() {
      // The provider clip may have left another model selected; the script answers any of them.
      await fresh()
    },
    async act() {
      await ask("帮我装上工单面板")
      await page.getByText("装好了，不用重启").waitFor()
      await sleep(900)
      await press(page, button("切换工作区"))
      await press(page, words("拓展").last())
      await press(page, words("工单").last(), 2000)
    },
  },
  mention: {
    async setup() {
      await fresh()
      const workspace = button("切换工作区")
      if ((await workspace.getAttribute("aria-expanded")) === "true") await workspace.click()
      await sleep(800)
    },
    async act() {
      await press(page, prompt(), 200)
      await type(page, "@工单", 1300)
      await press(page, words("工单12").last(), 600)
      await type(page, " 这个怎么修？", 700)
      await page.keyboard.press("Enter")
      await page.getByText("我先检查按钮的点击范围").waitFor()
    },
  },
  card: {
    async setup() {
      await fresh()
      await prompt().click()
      await page.keyboard.type("看看今天要做什么")
      await page.keyboard.press("Enter")
      await page.getByText("今天有两件事").waitFor()
      if (!(await button("带进对话").count())) {
        if ((await button("切换工作区").getAttribute("aria-expanded")) !== "true") await button("切换工作区").click()
        await sleep(800)
        if (await button("添加标签页").count()) await button("添加标签页").click()
        await sleep(600)
        await words("拓展").last().click()
        await sleep(500)
        await words("工单").last().click()
        await sleep(1200)
      }
    },
    async act() {
      await press(page, button("带进对话").first(), 1200)
      await ask("帮我处理这个")
      await page.getByText("我从首页按钮的点击范围开始查").waitFor()
    },
  },
}

// A window that opened before the sample conversations existed has not listed their project yet.
if (!(await page.getByRole("button", { name: "新建会话" }).count())) {
  await page.reload()
  await sleep(6000)
}

const ffmpeg = process.env.FFMPEG!
for (const name of names) {
  const clip = clips[name]
  if (!clip) throw new Error(`Unknown clip ${name}`)
  await prepare(page)
  await clip.setup()
  await prepare(page)
  await page.mouse.move(760, 430)
  const file = path.resolve(out, `${name}.mp4`)
  const recorder = Bun.spawn(
    [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-filter_complex",
      `gfxcapture=hwnd=${handle}:capture_cursor=0:max_framerate=60:width=-2:height=-2,hwdownload,format=bgra,fps=60`,
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", "-t", "90", file],
    { stdin: "pipe", stdout: "inherit", stderr: "inherit" },
  )
  await sleep(1500)
  const failure = await clip.act().then(
    () => undefined,
    (error: Error) => error,
  )
  if (failure) await page.screenshot({ path: path.resolve(out, `${name}-failed.png`) })
  await sleep(1800)
  recorder.stdin.write("q\n")
  recorder.stdin.flush()
  await recorder.exited
  console.log(failure ? `${name} FAILED ${failure.message.slice(0, 300)}` : `${name} recorded`)
  if (failure) process.exit(1)
}
process.exit(0)
