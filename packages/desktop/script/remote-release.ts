import { $ } from "bun"
import { mkdir, rename } from "node:fs/promises"
import { join, resolve } from "node:path"

const target = "linux-x64-baseline"

export function remoteName(version: string) {
  return `blackbean-${target}-${version}.tgz`
}

export async function buildRemote(output: string, version: string) {
  const dist = join(output, "remote")
  await $`bun run build ${`--outdir=${dist}`}`
    .cwd(resolve(import.meta.dir, "../../cli"))
    .env({ ...process.env, OPENCODE_CHANNEL: "latest", OPENCODE_VERSION: version, OPENCODE_TARGET: target })
  const bin = join(dist, "package", "bin")
  await mkdir(bin, { recursive: true })
  await rename(join(dist, `cli-${target}`, "bin", "opencode"), join(bin, "opencode"))
  const archive = join(output, remoteName(version))
  await $`tar -czf ${archive} -C ${dist} package/bin/opencode`

  return archive
}
