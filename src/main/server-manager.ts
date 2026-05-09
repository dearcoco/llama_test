import type { ChildProcess, SpawnOptions } from 'node:child_process'
import type { ServerStatus, StartServerArgs } from '@shared/types'

type SpawnFn = (cmd: string, args: string[], opts?: SpawnOptions) => ChildProcess
type FetchFn = typeof fetch
type ProbePortFn = (port: number, host?: string) => Promise<boolean>
type TreeKillFn = (pid: number, signal?: string, cb?: (err?: Error) => void) => void

export type ServerManagerDeps = {
  spawn: SpawnFn
  fetch: FetchFn
  probePort: ProbePortFn
  treeKill: TreeKillFn
  healthIntervalMs?: number
  healthTimeoutMs?: number
  killGraceMs?: number
}

export type StartArgs = StartServerArgs & { binPath: string }

const STDERR_TAIL_LINES = 30

export class ServerManager {
  private deps: Required<Omit<ServerManagerDeps, 'spawn' | 'fetch' | 'probePort' | 'treeKill'>> &
    Pick<ServerManagerDeps, 'spawn' | 'fetch' | 'probePort' | 'treeKill'>
  private child: ChildProcess | null = null
  private port: number | null = null
  private stderrBuf: string[] = []
  private listeners = new Set<(s: ServerStatus) => void>()
  private currentState: ServerStatus = { state: 'stopped' }

  constructor(deps: ServerManagerDeps) {
    this.deps = {
      ...deps,
      healthIntervalMs: deps.healthIntervalMs ?? 250,
      healthTimeoutMs: deps.healthTimeoutMs ?? 30_000,
      killGraceMs: deps.killGraceMs ?? 5_000
    }
  }

  onStatus(cb: (s: ServerStatus) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  getStatus(): ServerStatus {
    return this.currentState
  }

  private emit(s: ServerStatus): void {
    this.currentState = s
    for (const l of this.listeners) l(s)
  }

  async start(args: StartArgs): Promise<void> {
    if (this.child) throw new Error('Server is already running')
    const { binPath, modelPath, params } = args

    this.emit({ state: 'starting' })

    const taken = await this.deps.probePort(params.port, '127.0.0.1')
    if (taken) {
      const message = `Port ${params.port} is in use`
      this.emit({ state: 'error', message })
      throw new Error(message)
    }

    const argv = [
      '-m', modelPath,
      '-ngl', String(params.ngl),
      '--ctx-size', String(params.ctxSize),
      '--host', '127.0.0.1',
      '--port', String(params.port)
    ]

    let child: ChildProcess
    try {
      child = this.deps.spawn(binPath, argv, { windowsHide: true })
    } catch (err) {
      const message = (err as Error).message
      this.emit({ state: 'error', message })
      throw err
    }
    this.child = child
    this.port = params.port
    this.stderrBuf = []

    child.stderr?.on('data', (b: Buffer) => this.appendStderr(b.toString()))
    child.stdout?.on('data', (b: Buffer) => this.appendStderr(b.toString()))

    let exited = false
    let exitCode: number | null = null
    child.on('exit', (code) => {
      exited = true
      exitCode = code
    })

    const startedAt = Date.now()
    while (Date.now() - startedAt < this.deps.healthTimeoutMs) {
      if (exited) {
        const tail = this.tailStderr()
        const message = `Server exited with code ${exitCode}`
        this.emit({ state: 'error', message, stderrTail: tail })
        this.child = null
        throw new Error(message)
      }
      try {
        const res = await this.deps.fetch(`http://127.0.0.1:${params.port}/health`)
        if (res.ok) {
          this.emit({ state: 'running', port: params.port, pid: child.pid! })
          return
        }
      } catch {
        // ignore — server not up yet
      }
      await sleep(this.deps.healthIntervalMs)
    }

    // Timeout — kill and report
    const tail = this.tailStderr()
    if (child.pid) this.deps.treeKill(child.pid, 'SIGKILL')
    this.child = null
    const msg = 'Server did not become healthy in time'
    this.emit({ state: 'error', message: msg, stderrTail: tail })
    throw new Error(msg)
  }

  async stop(): Promise<void> {
    const child = this.child
    if (!child || !child.pid) {
      this.emit({ state: 'stopped' })
      return
    }
    const pid = child.pid

    await new Promise<void>((resolve) => {
      const onExit = (): void => {
        cleanup()
        resolve()
      }
      const cleanup = (): void => {
        child.off('exit', onExit)
      }
      child.on('exit', onExit)

      this.deps.treeKill(pid, 'SIGTERM', (err) => {
        if (err) {
          // Force kill on failure
          this.deps.treeKill(pid, 'SIGKILL', () => {})
        }
      })

      setTimeout(() => {
        this.deps.treeKill(pid, 'SIGKILL', () => {})
      }, this.deps.killGraceMs)
    })

    this.child = null
    this.emit({ state: 'stopped' })
  }

  getPid(): number | null {
    return this.child?.pid ?? null
  }

  private appendStderr(s: string): void {
    for (const line of s.split(/\r?\n/)) {
      if (!line) continue
      this.stderrBuf.push(line)
      if (this.stderrBuf.length > STDERR_TAIL_LINES * 4) {
        this.stderrBuf.splice(0, this.stderrBuf.length - STDERR_TAIL_LINES * 2)
      }
    }
  }

  private tailStderr(): string {
    return this.stderrBuf.slice(-STDERR_TAIL_LINES).join('\n')
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
