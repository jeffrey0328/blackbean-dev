import { SidebarProjects } from "@opencode/schema/sidebar-projects"
import { uuid } from "@opencode/util/uuid"
import { Option, Schema } from "effect"
import { produce } from "solid-js/store"
import type { ServerSDK } from "@/runtime/server/client"

type Project = { name: string; directory: string }

export function orderedKeys(keys: readonly string[], pins: readonly string[]) {
  const existing = new Set(keys)
  const pinned = pins.filter((key) => existing.delete(key))

  return [...pinned, ...existing]
}

export function closeSidebarProjects(groups: ReadonlyMap<string, Project>, keys: readonly string[]) {
  return produce<Record<string, string>>((closed) => {
    for (const key of keys) {
      const project = groups.get(key)

      if (project) closed[key] = project.name
    }
  })
}

export function sidebarProjects(input: {
  groups: () => ReadonlyMap<string, Project>
  keys: () => readonly string[]
  close: (keys: readonly string[]) => void
  closed: (directory: string) => boolean
}) {
  const view = uuid()

  const rows = () => {
    const groups = input.groups()

    return input.keys().flatMap((key) => {
      const project = groups.get(key)

      return project ? [{ key, project: { name: project.name, directory: project.directory } }] : []
    })
  }

  return (command: SidebarProjects.Command): SidebarProjects.Outcome => {
    if (command.type === "list") return { view, projects: rows().map((row) => row.project), closed: [], notClosed: [] }

    if (command.view !== view) return { error: "The sidebar window changed. List projects again. Nothing was closed." }

    const before = new Map(rows().map((row) => [row.project.directory, row]))
    const requested = [...new Set(command.directories)]

    const keys = requested.flatMap((directory) => {
      const row = before.get(directory)

      return row ? [row.key] : []
    })

    if (keys.length) input.close(keys)

    const projects = rows().map((row) => row.project)
    const remaining = new Set(projects.map((project) => project.directory))
    const closed: Project[] = []
    const notClosed: { directory: string; reason: string }[] = []

    for (const directory of requested) {
      const row = before.get(directory)

      if (row && input.closed(directory) && !remaining.has(directory)) {
        closed.push(row.project)
        continue
      }

      const reason = row
        ? "Closure not confirmed"
        : input.closed(directory)
          ? "Already closed"
          : "No exact open directory"

      notClosed.push({ directory, reason })
    }

    return { view, projects, closed, notClosed }
  }
}

const windowLock = "blackbean:conversation-sidebar"

const decodeRequest = Schema.decodeUnknownOption(SidebarProjects.Request)

export function listenSidebarProjects(
  sdk: Pick<ServerSDK, "event" | "api">,
  run: (command: SidebarProjects.Command) => SidebarProjects.Outcome,
) {
  const lifetime = new AbortController()
  const locks = navigator.locks
  const signal = lifetime.signal

  // Count mounted conversation windows even when minimized or unfocused. Settings windows do not mount this sidebar.
  const released = Promise.withResolvers<void>()

  void locks?.request(windowLock, { mode: "shared", signal }, () => released.promise).catch(() => undefined)

  const stop = sdk.event.listen((event) => {
    if (event.type !== `rpc.${SidebarProjects.Definition.id}.request`) return
    const request = decodeRequest(event.data)

    if (Option.isNone(request)) return
    const api = sdk.api
    const rpc = api.rpc(SidebarProjects.Definition)
    const options = { location: event.location, signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) }

    const handle = async () => {
      const claim = await rpc.claim(request.value, options)

      if (!claim) return
      const snapshot = await locks?.query()

      if (options.signal.aborted || sdk.api !== api || Date.now() >= claim.expires) return
      const windows = snapshot?.held?.filter((lock) => lock.name === windowLock)

      const outcome =
        windows?.length === 1
          ? run(claim.command)
          : { error: "Cannot identify a single local BlackBean sidebar window. Nothing was closed." }

      await rpc.reply({ ...request.value, token: claim.token, outcome }, options)
    }

    // A disconnected reply is unconfirmed. Never repeat a command: the server expires the pending request.
    void handle().catch(() => undefined)
  })

  return () => {
    stop()
    lifetime.abort()
    released.resolve()
  }
}
