import { describe, it, expect, vi, beforeEach } from 'vitest'
import { EventEmitter } from 'node:events'
import { ServerManager } from '../../src/main/server-manager'
import type { ServerStatus } from '@shared/types'

function makeFakeChild() {
  const emitter = new EventEmitter() as EventEmitter & {
    pid: number
    stdout: EventEmitter
    stderr: EventEmitter
    kill: () => void
  }
  emitter.pid = 12345
  emitter.stdout = new EventEmitter()
  emitter.stderr = new EventEmitter()
  emitter.kill = vi.fn()
  return emitter
}

describe('ServerManager', () => {
  let statuses: ServerStatus[]
  let recordStatus: (s: ServerStatus) => void

  beforeEach(() => {
    statuses = []
    recordStatus = (s) => statuses.push(s)
  })

  it('transitions stopped → starting → running on healthy boot', async () => {
    const child = makeFakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValue({ ok: true, status: 200 })
    const probePort = vi.fn().mockResolvedValue(false) // port free
    const treeKill = vi.fn()

    const sm = new ServerManager({ spawn, fetch: fetchFn, probePort, treeKill, healthIntervalMs: 5 })
    sm.onStatus(recordStatus)

    await sm.start({
      binPath: 'C:\\bin\\llama-server.exe',
      modelPath: 'D:\\m.gguf',
      params: { ngl: 0, ctxSize: 4096, port: 8080 }
    })

    expect(spawn).toHaveBeenCalledWith(
      'C:\\bin\\llama-server.exe',
      expect.arrayContaining(['-m', 'D:\\m.gguf', '--host', '127.0.0.1', '--port', '8080']),
      expect.any(Object)
    )
    expect(statuses[0].state).toBe('starting')
    expect(statuses.at(-1)).toMatchObject({ state: 'running', port: 8080, pid: 12345 })
  })

  it('emits error if /health does not return 200 within the timeout', async () => {
    const child = makeFakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 503 })
    const probePort = vi.fn().mockResolvedValue(false)
    const treeKill = vi.fn()

    const sm = new ServerManager({
      spawn,
      fetch: fetchFn,
      probePort,
      treeKill,
      healthIntervalMs: 1,
      healthTimeoutMs: 30
    })
    sm.onStatus(recordStatus)

    await expect(
      sm.start({
        binPath: 'x.exe',
        modelPath: 'y.gguf',
        params: { ngl: 0, ctxSize: 4096, port: 8080 }
      })
    ).rejects.toThrow(/healthy/i)

    expect(statuses.at(-1)?.state).toBe('error')
    expect(treeKill).toHaveBeenCalledWith(12345, expect.any(String))
  })

  it('refuses to start when the port is already in use', async () => {
    const spawn = vi.fn()
    const probePort = vi.fn().mockResolvedValue(true) // port taken
    const fetchFn = vi.fn()
    const treeKill = vi.fn()

    const sm = new ServerManager({ spawn, fetch: fetchFn, probePort, treeKill })
    sm.onStatus(recordStatus)

    await expect(
      sm.start({
        binPath: 'x.exe',
        modelPath: 'y.gguf',
        params: { ngl: 0, ctxSize: 4096, port: 8080 }
      })
    ).rejects.toThrow(/8080.*in use/i)

    expect(spawn).not.toHaveBeenCalled()
    expect(statuses.at(-1)?.state).toBe('error')
  })

  it('captures stderr tail and surfaces it on non-zero exit during boot', async () => {
    const child = makeFakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, status: 503 })
    const probePort = vi.fn().mockResolvedValue(false)
    const treeKill = vi.fn()

    const sm = new ServerManager({ spawn, fetch: fetchFn, probePort, treeKill, healthIntervalMs: 5 })
    sm.onStatus(recordStatus)

    const startPromise = sm.start({
      binPath: 'x.exe',
      modelPath: 'y.gguf',
      params: { ngl: 0, ctxSize: 4096, port: 8080 }
    })

    // Simulate the child writing to stderr and then exiting non-zero
    setTimeout(() => {
      child.stderr.emit('data', Buffer.from('error: failed to load model\n'))
      child.emit('exit', 1, null)
    }, 5)

    await expect(startPromise).rejects.toThrow()
    const last = statuses.at(-1)!
    expect(last.state).toBe('error')
    expect((last as Extract<ServerStatus, { state: 'error' }>).stderrTail).toMatch(/failed to load model/)
  })

  it('stop() invokes treeKill and transitions to stopped', async () => {
    const child = makeFakeChild()
    const spawn = vi.fn().mockReturnValue(child)
    const fetchFn = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    const probePort = vi.fn().mockResolvedValue(false)
    const treeKill = vi.fn((_pid, _sig, cb) => cb && cb())

    const sm = new ServerManager({ spawn, fetch: fetchFn, probePort, treeKill, healthIntervalMs: 1 })
    sm.onStatus(recordStatus)
    await sm.start({
      binPath: 'x.exe',
      modelPath: 'y.gguf',
      params: { ngl: 0, ctxSize: 4096, port: 8080 }
    })

    // Simulate the OS reporting child exit after kill
    queueMicrotask(() => child.emit('exit', 0, null))
    await sm.stop()
    expect(treeKill).toHaveBeenCalledWith(12345, expect.any(String), expect.any(Function))
    expect(statuses.at(-1)?.state).toBe('stopped')
  })
})
