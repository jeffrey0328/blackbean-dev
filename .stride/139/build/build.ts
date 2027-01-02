// Builds this branch's CLI and desktop app and unpacks the matching plain Electron, for recording in an isolated home.
// Usage: bun .stride/139/build/build.ts <work dir outside the checkout>
import { $ } from "bun"
import { existsSync } from "node:fs"
import { mkdir, readdir } from "node:fs/promises"
import path from "node:path"
import desktop from "../../../packages/desktop/package.json"

const root = path.resolve(import.meta.dir, "../../..")
const work = path.resolve(process.argv[2]!)
const cli = path.join(work, "cli")
const temp = path.join(work, "temp")
await mkdir(temp, { recursive: true })

const env = {
  ...process.env,
  TEMP: temp,
  TMP: temp,
  OPENCODE_CHANNEL: "latest",
  OPENCODE_DESKTOP_CLI_DIST: cli,
  OPENCODE_TARGET: "windows-x64",
  OPENCODE_VERSION: desktop.version,
  OPENCODE_DESKTOP_UPDATE_FEED: "",
}

await $`bun run build ${`--outdir=${cli}`}`
  .cwd(path.join(root, "packages/cli"))
  .env({ ...env, OPENCODE_TARGET: "windows-x64-baseline" })
await $`bun run build`.cwd(path.join(root, "packages/desktop")).env(env)

const cache = "D:/BleackBean-Env/electron-cache"
const zip = (await readdir(cache, { recursive: true })).find((file) => file.endsWith("win32-x64.zip") && file.includes("44.9.1"))!
const electron = path.join(work, "electron")
if (!existsSync(path.join(electron, "electron.exe"))) {
  await mkdir(electron, { recursive: true })
  await $`tar -xf ${path.join(cache, zip)} -C ${electron}`
}
console.log("built", desktop.version)
