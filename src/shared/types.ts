// Persisted settings (electron-store schema)
export type ServerParams = {
  ngl: number
  ctxSize: number
  port: number
}

export type SamplingParams = {
  temp: number
  topP: number
  maxTokens: number
  stop?: string[]
  // advanced (optional)
  topK?: number
  minP?: number
  repeatPenalty?: number
  presencePenalty?: number
  frequencyPenalty?: number
  seed?: number
  mirostat?: 0 | 1 | 2
}

export type Settings = {
  llamaServerPath: string
  modelsDir: string
  lastUsed: {
    modelPath?: string
    serverParams: ServerParams
    sampling: SamplingParams
    systemPrompt?: string
  }
}

// Model file metadata
export type ModelInfo = {
  path: string
  name: string       // basename without extension
  sizeBytes: number
  mtimeMs: number
}

// Server lifecycle state (main → renderer)
export type ServerState = 'stopped' | 'starting' | 'running' | 'error'

export type ServerStatus =
  | { state: 'stopped' }
  | { state: 'starting' }
  | { state: 'running'; port: number; pid: number }
  | { state: 'error'; message: string; stderrTail?: string }

// Metrics tick (main → renderer)
export type MetricsSnapshot = {
  cpu: number | null         // percent
  rssBytes: number | null
  vramUsedBytes: number | null
  vramTotalBytes: number | null
  gpuUtil: number | null     // percent
  // null on any field means "unavailable"
}

// IPC: renderer → main start payload
export type StartServerArgs = {
  modelPath: string
  params: ServerParams
}

// Window-exposed API (preload → renderer)
export type Api = {
  settings: {
    get(): Promise<Settings>
    set(patch: Partial<Settings>): Promise<Settings>
  }
  models: {
    list(): Promise<ModelInfo[]>
  }
  server: {
    start(args: StartServerArgs): Promise<void>
    stop(): Promise<void>
    onStatus(cb: (status: ServerStatus) => void): () => void
  }
  metrics: {
    onTick(cb: (snap: MetricsSnapshot) => void): () => void
  }
  dialog: {
    pickFile(filters?: { name: string; extensions: string[] }[]): Promise<string | null>
    pickFolder(): Promise<string | null>
  }
}

declare global {
  interface Window {
    api: Api
  }
}

// Default values used both by SettingsStore and renderer fallbacks
export const DEFAULT_SERVER_PARAMS: ServerParams = { ngl: 0, ctxSize: 4096, port: 8080 }
export const DEFAULT_SAMPLING: SamplingParams = { temp: 0.8, topP: 0.95, maxTokens: 512 }
