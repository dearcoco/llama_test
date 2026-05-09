import { contextBridge, ipcRenderer } from 'electron'
import type { Api, Settings, StartServerArgs, ModelInfo, ServerStatus, MetricsSnapshot } from '../shared/types'

const api: Api = {
  settings: {
    get: () => ipcRenderer.invoke('settings:get') as Promise<Settings>,
    set: (patch) => ipcRenderer.invoke('settings:set', patch) as Promise<Settings>
  },
  models: {
    list: () => ipcRenderer.invoke('models:list') as Promise<ModelInfo[]>
  },
  server: {
    start: (args: StartServerArgs) => ipcRenderer.invoke('server:start', args) as Promise<void>,
    stop: () => ipcRenderer.invoke('server:stop') as Promise<void>,
    onStatus: (cb) => {
      const listener = (_e: unknown, status: ServerStatus): void => cb(status)
      ipcRenderer.on('server:status', listener)
      return () => ipcRenderer.off('server:status', listener)
    }
  },
  metrics: {
    onTick: (cb) => {
      const listener = (_e: unknown, snap: MetricsSnapshot): void => cb(snap)
      ipcRenderer.on('metrics:tick', listener)
      return () => ipcRenderer.off('metrics:tick', listener)
    }
  },
  dialog: {
    pickFile: (filters) => ipcRenderer.invoke('dialog:pickFile', filters) as Promise<string | null>,
    pickFolder: () => ipcRenderer.invoke('dialog:pickFolder') as Promise<string | null>
  }
}

contextBridge.exposeInMainWorld('api', api)
