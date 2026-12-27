export * as ModelRelay from "./model-relay.js"

import { RequestExecutor, type HttpMiddleware } from "@opencode/ai/route"
import { Model } from "@opencode/schema/model"
import { Global } from "@opencode/util/global"
import { Effect, Schema, Semaphore } from "effect"
import { FetchHttpClient, HttpClient } from "effect/http"
import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { Tls } from "./effect/client-tls/client-tls.js"

// Keep SSH destinations outside project-controlled configuration and model settings.
const file = join(Global.Path.state, "model-relays.json")
const decode = Schema.decodeUnknownSync(Schema.fromJsonString(Model.Relays))
const writes = Semaphore.makeUnsafe(1)
const unavailable = "Request forwarding failed. Check the SSH connection and proxy port in Settings → Request forwarding. No direct connection was attempted."

export async function list(): Promise<Model.Relays> {
  const content = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined
    throw error
  })
  return content === undefined ? { servers: [], bindings: [] } : decode(content)
}

export async function read(id: string) {
  const state = await list()
  const binding = state.bindings.find((item) => item.providerID === id)
  if (!binding?.enabled) return
  const server = state.servers.find((item) => item.id === binding.serverID)
  if (!server) throw new Error(unavailable)
  return server
}

type Change =
  | { action: "bind"; binding: Model.RelayBinding }
  | { action: "save"; relay: Model.Relay; serverID?: string }
  | { action: "remove"; serverID: string }

export const update = (change: Change) =>
  writes.withPermit(
    Effect.tryPromise(async () => {
      const state = await list()
      const next = apply(state, change)
      await mkdir(Global.Path.state, { recursive: true, mode: 0o700 })
      const temporary = `${file}.${randomUUID()}`
      await writeFile(temporary, JSON.stringify(next), { mode: 0o600 })
      await rename(temporary, file)
      return next
    }),
  )

function apply(state: Model.Relays, change: Change): Model.Relays {
  if (change.action === "bind") {
    if (!state.servers.some((item) => item.id === change.binding.serverID)) throw new Error(unavailable)
    const others = state.bindings.filter((item) => item.providerID !== change.binding.providerID)
    return { ...state, bindings: [...others, change.binding] }
  }
  const id = change.serverID
  if (id && !state.servers.some((item) => item.id === id)) throw new Error(unavailable)
  if (change.action === "remove") {
    if (state.bindings.some((item) => item.serverID === id && item.enabled)) throw new Error("Relay in use")
    return {
      servers: state.servers.filter((item) => item.id !== id),
      bindings: state.bindings.filter((item) => item.serverID !== id),
    }
  }
  if (state.servers.some((item) => item.id !== id && item.name === change.relay.name))
    throw new Error("Duplicate relay")
  const server = { ...change.relay, id: id ?? randomUUID() }
  return {
    ...state,
    servers: id ? state.servers.map((item) => (item.id === id ? server : item)) : [...state.servers, server],
  }
}

function sshArgs(relay: Model.Relay) {
  return [
    "-T",
    "-o", "BatchMode=yes",
    "-o", "ConnectTimeout=10",
    "-o", "ServerAliveInterval=15",
    "-o", "ServerAliveCountMax=2",
    "-o", "RemoteCommand=none",
    "-o", "PermitLocalCommand=no",
    "-o", "StrictHostKeyChecking=yes",
    ...(relay.user ? ["-l", relay.user] : []),
    ...(relay.port ? ["-p", String(relay.port)] : []),
  ]
}

// A new server can be reached before the setup conversation installs its proxy.
export async function login(relay: Model.Relay, signal: AbortSignal) {
  const { execFile } = await import("node:child_process")
  await new Promise<void>((resolve, reject) => {
    const process = execFile(
      "ssh",
      [...sshArgs(relay), "-o", "ClearAllForwardings=yes", relay.host, "true"],
      { windowsHide: true, timeout: 20_000, signal },
      (error) => (error ? reject(error) : resolve()),
    )
    process.stdin?.end()
  })
}

// One loopback listener per request. Close it at headers; the accepted socket stays alive
// for the entire response stream. SSH -W needs neither a remote shell nor a public proxy.
async function tunnel(relay: Model.Relay) {
  const { createServer } = await import("node:net")
  const { spawn } = await import("node:child_process")
  const server = createServer((socket) => {
    const ssh = spawn(
      "ssh",
      [...sshArgs(relay), "-W", `127.0.0.1:${relay.proxyPort}`, relay.host],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    )
    const close = () => socket.destroy()
    ssh.on("error", close)
    ssh.stdin.on("error", close)
    ssh.stdout.on("error", close)
    socket.on("error", close)
    socket.on("close", () => ssh.kill())
    socket.pipe(ssh.stdin)
    ssh.stdout.pipe(socket)
  })
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, "127.0.0.1", resolve)
  })
  const address = server.address()
  if (!address || typeof address === "string") throw new Error(unavailable)
  return { proxy: `http://127.0.0.1:${address.port}`, close: () => server.close() }
}

export async function forward(relay: Model.Relay, url: Parameters<typeof fetch>[0], init?: RequestInit, tls?: Tls) {
  // Bun applies NO_PROXY even to explicit proxies, and its built-in "undici"
  // shim ignores the dispatcher. Use the installed package for an exclusive route.
  const undici = await import("undici/index.js")
  const request = url instanceof Request ? new Request(url, init) : new Request(String(url), init)
  if (tls && !request.url.startsWith("https:")) throw new Error(unavailable)
  const connection = await tunnel(relay)
  const dispatcher = new undici.ProxyAgent({ uri: connection.proxy, requestTls: tls, bodyTimeout: 0 })
  try {
    const result = await undici.fetch(request.url, {
      dispatcher,
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body: request.body,
      duplex: "half",
      signal: request.signal,
      redirect: tls ? "error" : request.redirect,
    })
    return new Response(result.body, { status: result.status, headers: Object.fromEntries(result.headers) })
  } catch (cause) {
    if (request.signal.aborted) throw cause
    throw new Error(unavailable)
  } finally {
    connection.close()
    // Graceful close waits for the response stream to finish or be cancelled.
    void dispatcher.close()
  }
}

export async function send(id: string, url: Parameters<typeof fetch>[0], init?: RequestInit) {
  const relay = await read(id)
  return relay ? forward(relay, url, init) : fetch(url, init)
}

export async function verify(relay: Model.Relay, endpoint: string | undefined, signal: AbortSignal) {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(20_000)])
  // Before a provider is selected, check the SSH hop and HTTP listener only.
  // OPTIONS * needs no external destination. Some forward proxies reject it with 400.
  if (!endpoint) {
    const { createConnection } = await import("node:net")
    const connection = await tunnel(relay)
    const socket = createConnection({ port: Number(new URL(connection.proxy).port), host: "127.0.0.1", signal: timeout })
    try {
      socket.write("OPTIONS * HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")
      socket.setEncoding("ascii")
      let line = ""
      for await (const chunk of socket) {
        line += chunk
        if (line.includes("\n") || line.length > 1024) break
      }
      if (!/^HTTP\/1\.[01] (?:2\d\d|400|404|405|501) /.test(line)) throw new Error(unavailable)
      return
    } finally {
      socket.destroy()
      connection.close()
    }
  }
  const url = new URL(endpoint)
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error(unavailable)
  const result = await forward(relay, url.origin, {
    method: "HEAD",
    redirect: "manual",
    signal: timeout,
  })
  // The probe deliberately sends no provider credentials. A protected origin can answer 401.
  if (result.status === 407 || result.status >= 500) throw new Error(unavailable)
}

export function middleware(relay: Model.Relay, hooks?: HttpMiddleware): HttpMiddleware {
  const execute: HttpMiddleware = (request) =>
    Effect.gen(function* () {
      const tls = yield* RequestExecutor.CurrentTls
      const send = (url: Parameters<typeof fetch>[0], init?: RequestInit) =>
        forward(relay, url, init, tls)
      return yield* HttpClient.execute(request).pipe(
        Effect.provide(FetchHttpClient.layer),
        Effect.provideService(FetchHttpClient.Fetch, Object.assign(send, { preconnect: fetch.preconnect })),
        Effect.mapError(() => new Error(unavailable)),
      )
    })
  return hooks ? (request, handler) => hooks(request, (sent) => execute(sent, handler)) : execute
}

export function transport(id: string): HttpMiddleware {
  return (request, handler) =>
    Effect.gen(function* () {
      const relay = yield* Effect.tryPromise({ try: () => read(id), catch: () => new Error(unavailable) })
      return yield* relay ? middleware(relay)(request, handler) : handler(request)
    })
}

export const route = (id: string) => RequestExecutor.withMiddleware(transport(id))
