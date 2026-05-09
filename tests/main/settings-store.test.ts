import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { Settings } from '@shared/types'

// In-memory backing for the mock so tests can assert persistence behaviour
let mockBacking: Record<string, unknown> = {}

vi.mock('electron-store', () => {
  return {
    default: class {
      private data: Record<string, unknown>
      constructor(opts?: { defaults?: Record<string, unknown> }) {
        this.data = { ...(opts?.defaults ?? {}), ...mockBacking }
        mockBacking = this.data
      }
      get store() {
        return this.data
      }
      set(key: string | Record<string, unknown>, value?: unknown): void {
        if (typeof key === 'string') {
          this.data[key] = value
        } else {
          Object.assign(this.data, key)
        }
        mockBacking = this.data
      }
    }
  }
})

import { SettingsStore } from '../../src/main/settings-store'

describe('SettingsStore', () => {
  beforeEach(() => {
    mockBacking = {}
  })

  it('returns defaults when nothing has been saved', () => {
    const store = new SettingsStore()
    const s = store.get()
    expect(s.llamaServerPath).toBe('')
    expect(s.modelsDir).toBe('')
    expect(s.lastUsed.serverParams).toEqual({ ngl: 0, ctxSize: 4096, port: 8080 })
    expect(s.lastUsed.sampling.temp).toBe(0.8)
  })

  it('persists a partial update and merges with previous state', () => {
    const store = new SettingsStore()
    store.setPartial({ llamaServerPath: 'C:\\tools\\llama-server.exe' })
    expect(store.get().llamaServerPath).toBe('C:\\tools\\llama-server.exe')
    expect(store.get().modelsDir).toBe('') // untouched

    store.setPartial({
      lastUsed: {
        modelPath: 'D:\\models\\m.gguf',
        serverParams: { ngl: 33, ctxSize: 8192, port: 8080 },
        sampling: { temp: 0.5, topP: 0.9, maxTokens: 256 }
      }
    })
    const after = store.get()
    expect(after.lastUsed.modelPath).toBe('D:\\models\\m.gguf')
    expect(after.lastUsed.serverParams.ngl).toBe(33)
    expect(after.llamaServerPath).toBe('C:\\tools\\llama-server.exe')
  })

  it('a new instance reads previously persisted values', () => {
    const a = new SettingsStore()
    a.setPartial({ modelsDir: 'D:\\models' })
    const b = new SettingsStore()
    expect(b.get().modelsDir).toBe('D:\\models')
  })
})
