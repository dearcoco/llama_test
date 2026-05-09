import { app, BrowserWindow } from 'electron'
import { spawn } from 'node:child_process'
import { join } from 'path'
import pidusage from 'pidusage'
import treeKill from 'tree-kill'
import { SettingsStore } from './settings-store'
import { ServerManager } from './server-manager'
import { MetricsCollector } from './metrics-collector'
import { runNvidiaSmi } from './nvidia-smi'
import { probePort } from './probe-port'
import { registerIpc, attachStreams, type AppContext } from './ipc'

let win: BrowserWindow | null = null

function createWindow(): BrowserWindow {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    backgroundColor: '#0a0a0a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })
  win.on('ready-to-show', () => win!.show())
  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}

const settings = new SettingsStore()
const serverManager = new ServerManager({
  spawn: (cmd, args, opts) => {
    const child = spawn(cmd, args, opts ?? {})
    // Mirror child output to the main-process console so the dev terminal
    // shows llama-server logs alongside Electron's own messages.
    child.stdout?.on('data', (b: Buffer) => process.stdout.write(`[llama] ${b}`))
    child.stderr?.on('data', (b: Buffer) => process.stderr.write(`[llama] ${b}`))
    return child
  },
  fetch: (input, init) => fetch(input as string, init),
  probePort,
  treeKill: ((pid, sig, cb) => treeKill(pid, sig, cb)) as (
    pid: number,
    signal?: string,
    cb?: (err?: Error) => void
  ) => void,
  healthTimeoutMs: 120_000
})
const metrics = new MetricsCollector({
  pidusage: async (pid) => {
    const r = await pidusage(pid)
    return { cpu: r.cpu, memory: r.memory }
  },
  nvidiaSmi: runNvidiaSmi
})

const ctx: AppContext = {
  settings,
  serverManager,
  metrics,
  getWindow: () => win
}

app.whenReady().then(() => {
  registerIpc(ctx)
  const w = createWindow()
  attachStreams(w, ctx)
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const newWin = createWindow()
      attachStreams(newWin, ctx)
    }
  })
})

app.on('before-quit', async (e) => {
  if (serverManager.getPid()) {
    e.preventDefault()
    metrics.detach()
    await serverManager.stop()
    app.exit(0)
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
