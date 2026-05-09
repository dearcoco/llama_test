import { ipcMain, BrowserWindow, dialog } from 'electron'
import type { Settings, StartServerArgs } from '@shared/types'
import { SettingsStore } from './settings-store'
import { listModels } from './model-scanner'
import { ServerManager } from './server-manager'
import { MetricsCollector } from './metrics-collector'

export type AppContext = {
  settings: SettingsStore
  serverManager: ServerManager
  metrics: MetricsCollector
  getWindow: () => BrowserWindow | null
}

export function registerIpc(ctx: AppContext): void {
  ipcMain.handle('settings:get', async () => ctx.settings.get())
  ipcMain.handle('settings:set', async (_e, patch: Partial<Settings>) => ctx.settings.setPartial(patch))

  ipcMain.handle('models:list', async () => {
    const dir = ctx.settings.get().modelsDir
    if (!dir) return []
    try {
      return await listModels(dir)
    } catch {
      return []
    }
  })

  ipcMain.handle('server:start', async (_e, args: StartServerArgs) => {
    const settings = ctx.settings.get()
    if (!settings.llamaServerPath) throw new Error('llama-server path is not configured')
    await ctx.serverManager.start({
      binPath: settings.llamaServerPath,
      modelPath: args.modelPath,
      params: args.params
    })
    const pid = ctx.serverManager.getPid()
    if (pid) ctx.metrics.attach(pid)
    // Persist last-used
    ctx.settings.setPartial({
      lastUsed: {
        ...settings.lastUsed,
        modelPath: args.modelPath,
        serverParams: args.params
      }
    })
  })

  ipcMain.handle('server:stop', async () => {
    ctx.metrics.detach()
    await ctx.serverManager.stop()
  })

  ipcMain.handle('dialog:pickFile', async (_e, filters?: { name: string; extensions: string[] }[]) => {
    const win = ctx.getWindow()
    const result = await dialog.showOpenDialog(win!, {
      properties: ['openFile'],
      filters: filters ?? []
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('dialog:pickFolder', async () => {
    const win = ctx.getWindow()
    const result = await dialog.showOpenDialog(win!, { properties: ['openDirectory'] })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })
}

export function attachStreams(win: BrowserWindow, ctx: AppContext): void {
  ctx.serverManager.onStatus((status) => {
    if (!win.isDestroyed()) win.webContents.send('server:status', status)
  })
  ctx.metrics.onTick((snap) => {
    if (!win.isDestroyed()) win.webContents.send('metrics:tick', snap)
  })
}
