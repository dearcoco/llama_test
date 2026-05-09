import { describe, it, expect } from 'vitest'
import { createServer } from 'node:net'
import { probePort } from '../../src/main/probe-port'

describe('probePort', () => {
  it('returns false for a free port', async () => {
    expect(await probePort(0)).toBe(false) // port 0 ⇒ ephemeral, never bound
  })

  it('returns true when something is listening on the port', async () => {
    const srv = createServer()
    await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()))
    const addr = srv.address()
    if (typeof addr === 'string' || !addr) throw new Error('no address')
    const port = addr.port
    expect(await probePort(port, '127.0.0.1')).toBe(true)
    await new Promise<void>((resolve) => srv.close(() => resolve()))
  })
})
