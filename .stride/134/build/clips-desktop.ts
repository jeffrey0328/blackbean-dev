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
  devices: {
    async setup() {
      await page.getByRole("button", { name: /切换设备/ }).click()
      await sleep(800)
      const known = await words("书房电脑").count()
      await page.keyboard.press("Escape")
      if (!known) {
        await words("更多").click()
        await sleep(600)
        await words("连接电脑").click()
        await sleep(1200)
        await button("添加设备").click()
        await sleep(600)
        await page.getByRole("menuitem", { name: "添加服务器" }).click()
        await sleep(800)
        await words("使用密码").click()
        await sleep(400)
        await page.locator("#dialog-server-url").fill("http://127.0.0.1:9540")
        await page.locator("#dialog-server-name").fill("书房电脑")
        await page.getByPlaceholder("密码").fill("demo")
        await page.getByRole("button", { name: "添加服务器", exact: true }).last().click()
        await sleep(2500)
        await page.keyboard.press("Escape")
        await sleep(800)
      }
      await button("首页").click()
      await sleep(1000)
    },
    async act() {
      await press(page, page.getByRole("button", { name: /切换设备/ }))
      await press(page, words("书房电脑").last(), 2200)
      await press(page, words("整理发布清单").first(), 1800)
      await press(page, page.getByRole("button", { name: /切换设备/ }))
      await press(page, words("本机").last(), 1800)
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
  provider: {
    setup: fresh,
    async act() {
      await press(page, words("示例模型").last())
      await press(page, words("添加提供商").last(), 900)
      await press(page, words("自定义").last())
      await press(page, page.getByPlaceholder("例如：我的服务"), 100)
      await type(page, "我的服务", 200)
      await press(page, page.getByPlaceholder("https://api.example.com/v1"), 100)
      await type(page, "http://127.0.0.1:9534/v1", 200)
      await press(page, page.getByPlaceholder("API 密钥"), 100)
      await type(page, "sample-key-123456", 200)
      await press(page, button("获取模型"), 1200)
      for (const model of ["sample-fast", "sample-pro", "sample-code"]) await press(page, words(model).last(), 150)
      await press(page, button("填入选中"), 900)
      await press(page, button("添加"), 1600)
      // Adding returns to the model picker: open the new provider to show the models it brought.
      await press(page, words("我的服务").last(), 1800)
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
