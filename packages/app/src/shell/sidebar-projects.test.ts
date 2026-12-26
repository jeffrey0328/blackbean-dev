import { expect, test } from "bun:test"
import { createMemo, createRoot } from "solid-js"
import { createStore, produce } from "solid-js/store"
import { closeSidebarProjects, orderedKeys, sidebarProjects } from "./sidebar-projects"

test("the displayed range closes only three fresh and four work directories, retaining pins and input focus", () => {
  const field = document.body.appendChild(document.createElement("input"))
  field.value = "typing"
  field.focus()
  field.setSelectionRange(2, 4)

  createRoot((dispose) => {
    const fresh = (n: number) => ({ name: "fresh", directory: `D:\\fresh-${n}\\fresh` })
    const work = (n: number) => ({ name: "work", directory: `D:\\work-${n}\\work` })
    const all = [fresh(0), fresh(1), fresh(2), fresh(3), work(1), work(2), work(3), work(4), work(0)]
    const key = (directory: string) => `sidecar\0${directory}`
    const [prefs, setPrefs] = createStore<{ closed: Record<string, string> }>({ closed: {} })
    const closed = (directory: string) => prefs.closed[key(directory)] !== undefined

    const groups = createMemo(
      () => new Map(all.flatMap((p) => (closed(p.directory) ? [] : [[key(p.directory), p] as const]))),
    )

    const pins = [key(work(0).directory), key("absent")]

    const sidebar = sidebarProjects({
      groups,
      keys: () => orderedKeys([...groups().keys()], pins),
      close: (keys) => setPrefs("closed", closeSidebarProjects(groups(), keys)),
      closed,
    })

    const list = sidebar({ type: "list" })

    if ("error" in list) throw new Error(list.error)
    expect(list.projects).toEqual([work(0), fresh(0), fresh(1), fresh(2), fresh(3), work(1), work(2), work(3), work(4)])
    const view = list.view
    const targets = [fresh(1), fresh(2), fresh(3), work(1), work(2), work(3), work(4)]

    expect(sidebar({ type: "close", view: "another-window", directories: [fresh(1).directory] })).toHaveProperty(
      "error",
    )
    expect(sidebar({ type: "close", view, directories: ["fresh", "work"] })).toMatchObject({ closed: [] })
    expect(prefs.closed).toEqual({})
    expect(
      sidebar({
        type: "close",
        view,
        directories: [fresh(1).directory, ...targets.map((p) => p.directory), "D:\\gone"],
      }),
    ).toEqual({
      view,
      projects: [work(0), fresh(0)],
      closed: targets,
      notClosed: [{ directory: "D:\\gone", reason: "No exact open directory" }],
    })
    expect(sidebar({ type: "close", view, directories: [fresh(1).directory] })).toMatchObject({
      closed: [],
      notClosed: [{ directory: fresh(1).directory, reason: "Already closed" }],
    })
    expect(document.activeElement).toBe(field)
    expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(["typing", 2, 4])
    setPrefs(
      "closed",
      produce((closed) => {
        delete closed[key(fresh(1).directory)]
      }),
    )
    expect(sidebar({ type: "list" })).toMatchObject({ projects: [work(0), fresh(0), fresh(1)] })
    dispose()
  })
  field.remove()
})

test("a project still in the sidebar after close is reported as unconfirmed", () => {
  const sidebar = sidebarProjects({
    groups: () => new Map([["entry", { name: "work", directory: "D:\\work" }]]),
    keys: () => ["entry"],
    close: () => undefined,
    closed: () => false,
  })

  const list = sidebar({ type: "list" })

  if ("error" in list) throw new Error(list.error)
  expect(sidebar({ type: "close", view: list.view, directories: ["D:\\work"] })).toMatchObject({
    closed: [],
    notClosed: [{ directory: "D:\\work", reason: "Closure not confirmed" }],
  })
})
