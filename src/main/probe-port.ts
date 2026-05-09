import { createConnection } from 'node:net'

export function probePort(port: number, host = '127.0.0.1'): Promise<boolean> {
  if (port === 0) return Promise.resolve(false)
  return new Promise((resolve) => {
    const socket = createConnection({ port, host })
    let settled = false
    const done = (taken: boolean): void => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(taken)
    }
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
    socket.setTimeout(500, () => done(false))
  })
}
