import { create } from 'zustand'
import type {
  ModelInfo,
  Settings,
  ServerStatus,
  MetricsSnapshot,
  ServerParams,
  SamplingParams
} from '@shared/types'
import { DEFAULT_SAMPLING, DEFAULT_SERVER_PARAMS } from '@shared/types'

type RunStats = {
  startedAt: number | null
  firstTokenAt: number | null
  tokenCount: number
}

type State = {
  settings: Settings | null
  models: ModelInfo[]
  selectedModelPath: string | null
  serverParams: ServerParams
  sampling: SamplingParams
  systemPrompt: string
  prompt: string
  responseText: string
  serverStatus: ServerStatus
  metrics: MetricsSnapshot | null
  liveTokensPerSec: number | null
  isStreaming: boolean
  runStats: RunStats

  // actions
  refreshSettings: () => Promise<void>
  refreshModels: () => Promise<void>
  setSelectedModel: (path: string) => void
  setServerParams: (p: Partial<ServerParams>) => void
  setSampling: (p: Partial<SamplingParams>) => void
  setSystemPrompt: (s: string) => void
  setPrompt: (s: string) => void
  startServer: () => Promise<void>
  stopServer: () => Promise<void>
  beginStream: () => void
  appendToken: (t: string) => void
  endStream: () => void
  resetResponse: () => void
}

export const useStore = create<State>((set, get) => ({
  settings: null,
  models: [],
  selectedModelPath: null,
  serverParams: DEFAULT_SERVER_PARAMS,
  sampling: DEFAULT_SAMPLING,
  systemPrompt: '',
  prompt: '',
  responseText: '',
  serverStatus: { state: 'stopped' },
  metrics: null,
  liveTokensPerSec: null,
  isStreaming: false,
  runStats: { startedAt: null, firstTokenAt: null, tokenCount: 0 },

  refreshSettings: async () => {
    const s = await window.api.settings.get()
    set({
      settings: s,
      serverParams: s.lastUsed.serverParams,
      sampling: s.lastUsed.sampling,
      systemPrompt: s.lastUsed.systemPrompt ?? '',
      selectedModelPath: s.lastUsed.modelPath ?? null
    })
  },

  refreshModels: async () => {
    const list = await window.api.models.list()
    set({ models: list })
  },

  setSelectedModel: (path) => set({ selectedModelPath: path }),
  setServerParams: (p) => set((s) => ({ serverParams: { ...s.serverParams, ...p } })),
  setSampling: (p) => set((s) => ({ sampling: { ...s.sampling, ...p } })),
  setSystemPrompt: (systemPrompt) => set({ systemPrompt }),
  setPrompt: (prompt) => set({ prompt }),

  startServer: async () => {
    const { selectedModelPath, serverParams } = get()
    if (!selectedModelPath) throw new Error('No model selected')
    await window.api.server.start({ modelPath: selectedModelPath, params: serverParams })
  },

  stopServer: async () => {
    await window.api.server.stop()
  },

  beginStream: () =>
    set({
      isStreaming: true,
      responseText: '',
      runStats: { startedAt: Date.now(), firstTokenAt: null, tokenCount: 0 },
      liveTokensPerSec: null
    }),

  appendToken: (t) =>
    set((s) => {
      const stats = { ...s.runStats }
      if (stats.firstTokenAt == null) stats.firstTokenAt = Date.now()
      // Approximate token count by counting whitespace-trimmed pieces; for live t/s
      // a 1:1 proxy on chunk count is good enough for display.
      stats.tokenCount += 1
      const elapsed = (Date.now() - (stats.firstTokenAt ?? Date.now())) / 1000
      const tps = elapsed > 0 ? stats.tokenCount / elapsed : null
      return {
        responseText: s.responseText + t,
        runStats: stats,
        liveTokensPerSec: tps
      }
    }),

  endStream: () => set({ isStreaming: false }),

  resetResponse: () =>
    set({
      responseText: '',
      runStats: { startedAt: null, firstTokenAt: null, tokenCount: 0 },
      liveTokensPerSec: null
    })
}))

// Module-level wiring to IPC events. Idempotent: calling installSubscriptions multiple times still works.
let subscribed = false
export function installSubscriptions(): void {
  if (subscribed) return
  subscribed = true
  window.api.server.onStatus((status) => useStore.setState({ serverStatus: status }))
  window.api.metrics.onTick((snap) => useStore.setState({ metrics: snap }))
}
