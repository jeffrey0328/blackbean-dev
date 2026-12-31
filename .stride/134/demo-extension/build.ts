// Builds the sample extension into <out dir>. Usage: bun .stride/134/demo-extension/build.ts <out dir>
import path from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"
import { copyFile, mkdir } from "node:fs/promises"
import { gui } from "../../../packages/plugin/src/gui/vite"

const root = path.resolve(import.meta.dir, "../../..")
const out = path.resolve(process.argv[2])
const { build } = await import(pathToFileURL(createRequire(path.join(root, "packages/app/package.json")).resolve("vite")).href)

await mkdir(path.join(out, "src"), { recursive: true })
await copyFile(path.join(import.meta.dir, "gui.tsx"), path.join(out, "src/gui.tsx"))
await Bun.write(
  path.join(out, "package.json"),
  JSON.stringify({ name: "work-orders", private: true, type: "module", exports: { "./gui-experimental": "./dist/gui-experimental.cjs" } }),
)
await build({ configFile: false, envFile: false, logLevel: "error", root: out, plugins: [gui()] })
