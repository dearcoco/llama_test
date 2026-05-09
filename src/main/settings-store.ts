import Store from 'electron-store'
import type { Settings } from '@shared/types'
import { DEFAULT_SAMPLING, DEFAULT_SERVER_PARAMS } from '@shared/types'

const DEFAULTS: Settings = {
  llamaServerPath: '',
  modelsDir: '',
  lastUsed: {
    serverParams: DEFAULT_SERVER_PARAMS,
    sampling: DEFAULT_SAMPLING
  }
}

export class SettingsStore {
  private store: Store<Settings>

  constructor() {
    this.store = new Store<Settings>({
      name: 'settings',
      defaults: DEFAULTS
    })
  }

  get(): Settings {
    return this.store.store
  }

  setPartial(patch: Partial<Settings>): Settings {
    const current = this.get()
    const merged: Settings = {
      ...current,
      ...patch,
      lastUsed: { ...current.lastUsed, ...(patch.lastUsed ?? {}) }
    }
    // Set top-level keys individually to keep the store object identity sane
    for (const key of Object.keys(merged) as (keyof Settings)[]) {
      this.store.set(key as string, merged[key])
    }
    return this.get()
  }
}
