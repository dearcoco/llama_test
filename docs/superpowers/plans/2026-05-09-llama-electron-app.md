# llama.cpp Local Model Playground — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Windows-only Electron + React + TS desktop app that spawns `llama-server.exe` as a child process, drives single-shot prompts via direct HTTP/SSE from the renderer, and surfaces NVIDIA GPU and process metrics in a status bar.

**Architecture:** Three processes — Electron main owns child-process lifecycle and OS metric polling, Electron renderer (React) holds the Playground UI and talks to `llama-server` directly over HTTP/SSE for prompt streaming, `llama-server` runs on `127.0.0.1:<port>` as a child of main. IPC carries server lifecycle commands and metric snapshots only; prompt traffic does not pass through IPC.

**Tech Stack:** electron-vite, Electron, React 18, TypeScript, Tailwind CSS, Zustand, electron-store, pidusage, tree-kill, Vitest, @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-05-09-llama-electron-app-design.md`

---

## How to use this plan

Each task is self-contained: file paths, exact code, and exact commands. Run tasks in order — later tasks reference modules and types defined in earlier ones. Commit at the end of every task. Do NOT skip the "run the failing test first" step in TDD tasks; if the test passes before implementation exists, the test is wrong and must be fixed before proceeding.

Conventions used throughout this plan:
- All paths are relative to the repository root `C:\_projects.rnd\llama_test\`.
- Shell commands assume a PowerShell-compatible shell. Where commands differ on bash vs. PowerShell, both are shown.
- Commit messages follow Conventional Commits (`feat:`, `test:`, `chore:`, `refactor:`).

---

## Task 1: Bootstrap electron-vite project

**Files:**
- Create: `package.json`, `electron.vite.config.ts`, `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `index.html`, `.gitignore`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/index.html`, `src/renderer/src/main.tsx`, `src/renderer/src/App.tsx`

- [ ] **Step 1: Create the package.json**

Create file `package.json`:

```json
{
  "name": "llama-test",
  "version": "0.1.0",
  "private": true,
  "main": "./out/main/index.js",
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build",
    "preview": "electron-vite preview",
    "typecheck:node": "tsc --noEmit -p tsconfig.node.json",
    "typecheck:web": "tsc --noEmit -p tsconfig.web.json",
    "typecheck": "npm run typecheck:node && npm run typecheck:web",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "electron-store": "^10.0.0",
    "pidusage": "^4.0.0",
    "tree-kill": "^1.2.2",
    "zustand": "^5.0.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "electron": "^33.0.0",
    "electron-vite": "^2.3.0",
    "vite": "^5.4.0",
    "typescript": "^5.6.0",
    "@types/node": "^22.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "@types/pidusage": "^2.0.5",
    "@vitejs/plugin-react": "^4.3.0",
    "vitest": "^2.1.0",
    "@testing-library/react": "^16.0.0",
    "@testing-library/jest-dom": "^6.5.0",
    "jsdom": "^25.0.0",
    "tailwindcss": "^3.4.0",
    "postcss": "^8.4.0",
    "autoprefixer": "^10.4.0"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: completes without errors. `node_modules/` populated.

- [ ] **Step 3: Create the .gitignore**

Create file `.gitignore`:

```
node_modules/
out/
dist/
.vite/
*.log
.DS_Store
.env
.env.local
```

- [ ] **Step 4: Create electron-vite config**

Create file `electron.vite.config.ts`:

```ts
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import { resolve } from 'path'
import react from '@vitejs/plugin-react'

const sharedAlias = { '@shared': resolve(__dirname, 'src/shared') }

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: sharedAlias },
    build: { outDir: 'out/main' }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: sharedAlias },
    build: { outDir: 'out/preload' }
  },
  renderer: {
    root: 'src/renderer',
    resolve: {
      alias: {
        ...sharedAlias,
        '@renderer': resolve(__dirname, 'src/renderer/src')
      }
    },
    plugins: [react()],
    build: { outDir: 'out/renderer' }
  }
})
```

- [ ] **Step 5: Create TypeScript configs**

Create file `tsconfig.json`:

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.node.json" },
    { "path": "./tsconfig.web.json" }
  ]
}
```

Create file `tsconfig.node.json`:

```json
{
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "target": "ES2022",
    "lib": ["ES2022"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "types": ["node"],
    "baseUrl": ".",
    "paths": {
      "@shared/*": ["src/shared/*"]
    }
  },
  "include": ["src/main/**/*", "src/preload/**/*", "src/shared/**/*", "tests/main/**/*", "electron.vite.config.ts"]
}
```

Create file `tsconfig.web.json`:

```json
{
  "compilerOptions": {
    "composite": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "baseUrl": ".",
    "paths": {
      "@shared/*": ["src/shared/*"],
      "@renderer/*": ["src/renderer/src/*"]
    }
  },
  "include": ["src/renderer/src/**/*", "src/shared/**/*", "src/preload/**/*"]
}
```

- [ ] **Step 6: Create the renderer entry point**

Create file `src/renderer/index.html`:

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>llama Playground</title>
  </head>
  <body class="bg-neutral-950 text-neutral-100">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Create file `src/renderer/src/main.tsx`:

```tsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

Create file `src/renderer/src/App.tsx`:

```tsx
export default function App() {
  return (
    <div className="p-6">
      <h1 className="text-xl">llama Playground</h1>
      <p className="text-sm text-neutral-400">Bootstrap successful.</p>
    </div>
  )
}
```

- [ ] **Step 7: Create the main process entry**

Create file `src/main/index.ts`:

```ts
import { app, BrowserWindow } from 'electron'
import { join } from 'path'

function createWindow(): void {
  const win = new BrowserWindow({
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
  win.on('ready-to-show', () => win.show())
  if (process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
```

- [ ] **Step 8: Create the preload stub**

Create file `src/preload/index.ts`:

```ts
import { contextBridge } from 'electron'

contextBridge.exposeInMainWorld('api', {})
```

- [ ] **Step 9: Set up Tailwind**

Create file `tailwind.config.js`:

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: []
}
```

Create file `postcss.config.js`:

```js
export default {
  plugins: { tailwindcss: {}, autoprefixer: {} }
}
```

Create file `src/renderer/src/styles/index.css`:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 10: Smoke run the dev server**

Run: `npm run dev`
Expected: Electron window opens showing "llama Playground" / "Bootstrap successful." Close the window.

- [ ] **Step 11: Run typecheck**

Run: `npm run typecheck`
Expected: PASS, no errors.

- [ ] **Step 12: Commit**

```bash
git add .
git commit -m "chore: bootstrap electron-vite + react + tailwind project"
```

---

## Task 2: Shared types

**Files:**
- Create: `src/shared/types.ts`

This file is the single source of truth for IPC payloads shared between main and renderer. It is imported via `@shared/types`.

- [ ] **Step 1: Create the shared types file**

Create file `src/shared/types.ts`:

```ts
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
```

- [ ] **Step 2: Run typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/shared/types.ts
git commit -m "feat(shared): define IPC payload types and settings schema"
```

---

## Task 3: Set up Vitest

**Files:**
- Create: `vitest.config.ts`, `tests/setup.ts`

- [ ] **Step 1: Create the vitest config**

Create file `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/renderer/src')
    }
  },
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    environmentMatchGlobs: [
      ['tests/renderer/**', 'jsdom'],
      ['src/renderer/**', 'jsdom']
    ],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx', 'src/**/*.test.ts', 'src/**/*.test.tsx']
  }
})
```

- [ ] **Step 2: Create the test setup file**

Create file `tests/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest'
```

- [ ] **Step 3: Sanity-check: write a trivial passing test**

Create file `tests/main/sanity.test.ts`:

```ts
import { describe, it, expect } from 'vitest'

describe('vitest sanity', () => {
  it('runs', () => {
    expect(1 + 1).toBe(2)
  })
})
```

- [ ] **Step 4: Run the tests**

Run: `npm test`
Expected: PASS, 1 test passed.

- [ ] **Step 5: Delete the sanity test**

Delete file `tests/main/sanity.test.ts`.

- [ ] **Step 6: Commit**

```bash
git add vitest.config.ts tests/setup.ts package.json
git commit -m "chore: configure vitest with jsdom for renderer tests"
```

---

## Task 4: SettingsStore (TDD)

**Files:**
- Create: `tests/main/settings-store.test.ts`
- Create: `src/main/settings-store.ts`

`SettingsStore` is a thin typed wrapper around `electron-store`. It owns defaults, validates that `llamaServerPath` and `modelsDir` are strings, and exposes `get` / `setPartial` methods.

- [ ] **Step 1: Write the failing test**

Create file `tests/main/settings-store.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the test — verify it fails**

Run: `npm test -- settings-store`
Expected: FAIL with "Cannot find module '../../src/main/settings-store'".

- [ ] **Step 3: Write the minimal implementation**

Create file `src/main/settings-store.ts`:

```ts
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
```

- [ ] **Step 4: Run the test — verify it passes**

Run: `npm test -- settings-store`
Expected: PASS, 3 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/main/settings-store.ts tests/main/settings-store.test.ts
git commit -m "feat(main): add SettingsStore with electron-store backing"
```

---

## Task 5: ModelScanner (TDD)

**Files:**
- Create: `tests/main/model-scanner.test.ts`
- Create: `src/main/model-scanner.ts`

`ModelScanner.list(dir)` reads `dir`, filters `*.gguf` files (case-insensitive), and returns `ModelInfo[]` sorted by name. Throws a typed error when the directory does not exist; returns `[]` when it exists but has no `.gguf` files.

- [ ] **Step 1: Write the failing test**

Create file `tests/main/model-scanner.test.ts`:

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { listModels } from '../../src/main/model-scanner'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'llama-test-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('ModelScanner.listModels', () => {
  it('returns gguf files with metadata, sorted by name', async () => {
    await writeFile(join(dir, 'b.gguf'), Buffer.alloc(2048))
    await writeFile(join(dir, 'a.GGUF'), Buffer.alloc(1024))
    await writeFile(join(dir, 'readme.txt'), 'no')
    const result = await listModels(dir)
    expect(result.map((m) => m.name)).toEqual(['a', 'b'])
    expect(result[0].sizeBytes).toBe(1024)
    expect(result[1].sizeBytes).toBe(2048)
    expect(result[0].path.endsWith('a.GGUF')).toBe(true)
    expect(result[0].mtimeMs).toBeGreaterThan(0)
  })

  it('returns empty array for a directory with no gguf files', async () => {
    await writeFile(join(dir, 'note.txt'), 'x')
    const result = await listModels(dir)
    expect(result).toEqual([])
  })

  it('throws a tagged error when the directory does not exist', async () => {
    await expect(listModels(join(dir, 'nope'))).rejects.toMatchObject({
      code: 'MODELS_DIR_NOT_FOUND'
    })
  })

  it('does not recurse into subdirectories', async () => {
    const sub = join(dir, 'sub')
    await mkdir(sub)
    await writeFile(join(sub, 'inside.gguf'), Buffer.alloc(10))
    const result = await listModels(dir)
    expect(result).toEqual([])
  })
})
```

- [ ] **Step 2: Run the test — verify it fails**

Run: `npm test -- model-scanner`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the minimal implementation**

Create file `src/main/model-scanner.ts`:

```ts
import { readdir, stat } from 'node:fs/promises'
import { join, basename, extname } from 'node:path'
import type { ModelInfo } from '@shared/types'

export class ModelsDirError extends Error {
  code: 'MODELS_DIR_NOT_FOUND' | 'MODELS_DIR_UNREADABLE'
  constructor(code: ModelsDirError['code'], message: string) {
    super(message)
    this.code = code
  }
}

export async function listModels(dir: string): Promise<ModelInfo[]> {
  let entries: string[]
  try {
    entries = await readdir(dir)
  } catch (err) {
    const e = err as NodeJS.ErrnoException
    if (e.code === 'ENOENT') {
      throw new ModelsDirError('MODELS_DIR_NOT_FOUND', `Folder not found: ${dir}`)
    }
    throw new ModelsDirError('MODELS_DIR_UNREADABLE', `Cannot read folder: ${dir}`)
  }

  const ggufs = entries.filter((name) => extname(name).toLowerCase() === '.gguf')
  const results: ModelInfo[] = []
  for (const name of ggufs) {
    const full = join(dir, name)
    let st
    try {
      st = await stat(full)
    } catch {
      continue
    }
    if (!st.isFile()) continue
    results.push({
      path: full,
      name: basename(name, extname(name)),
      sizeBytes: st.size,
      mtimeMs: st.mtimeMs
    })
  }
  results.sort((a, b) => a.name.localeCompare(b.name))
  return results
}
```

- [ ] **Step 4: Run the test — verify it passes**

Run: `npm test -- model-scanner`
Expected: PASS, 4 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/main/model-scanner.ts tests/main/model-scanner.test.ts
git commit -m "feat(main): add ModelScanner.listModels with typed errors"
```

---

## Task 6: ServerManager (TDD)

**Files:**
- Create: `tests/main/server-manager.test.ts`
- Create: `src/main/server-manager.ts`

`ServerManager` owns the `llama-server` child process. It exposes:
- `start({ binPath, modelPath, params })` — pre-flight port check, spawn, poll `/health`, transition through `starting → running` or `error`.
- `stop()` — `tree-kill` + 5s SIGKILL fallback.
- An `onStatus(cb)` event subscription.

The implementation accepts injected dependencies (`spawn`, `fetch`, `treeKill`, `probePort`) so tests can drive it without real I/O.

- [ ] **Step 1: Write the failing test**

Create file `tests/main/server-manager.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the test — verify it fails**

Run: `npm test -- server-manager`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create file `src/main/server-manager.ts`:

```ts
import type { ChildProcess, SpawnOptions } from 'node:child_process'
import type { ServerStatus, StartServerArgs } from '@shared/types'

type SpawnFn = (cmd: string, args: string[], opts?: SpawnOptions) => ChildProcess
type FetchFn = typeof fetch
type ProbePortFn = (port: number, host?: string) => Promise<boolean>
type TreeKillFn = (pid: number, signal?: string, cb?: (err?: Error) => void) => void

export type ServerManagerDeps = {
  spawn: SpawnFn
  fetch: FetchFn
  probePort: ProbePortFn
  treeKill: TreeKillFn
  healthIntervalMs?: number
  healthTimeoutMs?: number
  killGraceMs?: number
}

export type StartArgs = StartServerArgs & { binPath: string }

const STDERR_TAIL_LINES = 30

export class ServerManager {
  private deps: Required<Omit<ServerManagerDeps, 'spawn' | 'fetch' | 'probePort' | 'treeKill'>> &
    Pick<ServerManagerDeps, 'spawn' | 'fetch' | 'probePort' | 'treeKill'>
  private child: ChildProcess | null = null
  private port: number | null = null
  private stderrBuf: string[] = []
  private listeners = new Set<(s: ServerStatus) => void>()
  private currentState: ServerStatus = { state: 'stopped' }

  constructor(deps: ServerManagerDeps) {
    this.deps = {
      ...deps,
      healthIntervalMs: deps.healthIntervalMs ?? 250,
      healthTimeoutMs: deps.healthTimeoutMs ?? 30_000,
      killGraceMs: deps.killGraceMs ?? 5_000
    }
  }

  onStatus(cb: (s: ServerStatus) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  getStatus(): ServerStatus {
    return this.currentState
  }

  private emit(s: ServerStatus): void {
    this.currentState = s
    for (const l of this.listeners) l(s)
  }

  async start(args: StartArgs): Promise<void> {
    if (this.child) throw new Error('Server is already running')
    const { binPath, modelPath, params } = args

    this.emit({ state: 'starting' })

    const taken = await this.deps.probePort(params.port, '127.0.0.1')
    if (taken) {
      const message = `Port ${params.port} is in use`
      this.emit({ state: 'error', message })
      throw new Error(message)
    }

    const argv = [
      '-m', modelPath,
      '-ngl', String(params.ngl),
      '--ctx-size', String(params.ctxSize),
      '--host', '127.0.0.1',
      '--port', String(params.port)
    ]

    let child: ChildProcess
    try {
      child = this.deps.spawn(binPath, argv, { windowsHide: true })
    } catch (err) {
      const message = (err as Error).message
      this.emit({ state: 'error', message })
      throw err
    }
    this.child = child
    this.port = params.port
    this.stderrBuf = []

    child.stderr?.on('data', (b: Buffer) => this.appendStderr(b.toString()))
    child.stdout?.on('data', (b: Buffer) => this.appendStderr(b.toString()))

    let exited = false
    let exitCode: number | null = null
    child.on('exit', (code) => {
      exited = true
      exitCode = code
    })

    const startedAt = Date.now()
    while (Date.now() - startedAt < this.deps.healthTimeoutMs) {
      if (exited) {
        const tail = this.tailStderr()
        const message = `Server exited with code ${exitCode}`
        this.emit({ state: 'error', message, stderrTail: tail })
        this.child = null
        throw new Error(message)
      }
      try {
        const res = await this.deps.fetch(`http://127.0.0.1:${params.port}/health`)
        if (res.ok) {
          this.emit({ state: 'running', port: params.port, pid: child.pid! })
          return
        }
      } catch {
        // ignore — server not up yet
      }
      await sleep(this.deps.healthIntervalMs)
    }

    // Timeout — kill and report
    const tail = this.tailStderr()
    if (child.pid) this.deps.treeKill(child.pid, 'SIGKILL')
    this.child = null
    const msg = 'Server did not become healthy in time'
    this.emit({ state: 'error', message: msg, stderrTail: tail })
    throw new Error(msg)
  }

  async stop(): Promise<void> {
    const child = this.child
    if (!child || !child.pid) {
      this.emit({ state: 'stopped' })
      return
    }
    const pid = child.pid

    await new Promise<void>((resolve) => {
      const onExit = (): void => {
        cleanup()
        resolve()
      }
      const cleanup = (): void => {
        child.off('exit', onExit)
      }
      child.on('exit', onExit)

      this.deps.treeKill(pid, 'SIGTERM', (err) => {
        if (err) {
          // Force kill on failure
          this.deps.treeKill(pid, 'SIGKILL', () => {})
        }
      })

      setTimeout(() => {
        this.deps.treeKill(pid, 'SIGKILL', () => {})
      }, this.deps.killGraceMs)
    })

    this.child = null
    this.emit({ state: 'stopped' })
  }

  getPid(): number | null {
    return this.child?.pid ?? null
  }

  private appendStderr(s: string): void {
    for (const line of s.split(/\r?\n/)) {
      if (!line) continue
      this.stderrBuf.push(line)
      if (this.stderrBuf.length > STDERR_TAIL_LINES * 4) {
        this.stderrBuf.splice(0, this.stderrBuf.length - STDERR_TAIL_LINES * 2)
      }
    }
  }

  private tailStderr(): string {
    return this.stderrBuf.slice(-STDERR_TAIL_LINES).join('\n')
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
```

- [ ] **Step 4: Run the tests — verify all pass**

Run: `npm test -- server-manager`
Expected: PASS, 5 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/main/server-manager.ts tests/main/server-manager.test.ts
git commit -m "feat(main): add ServerManager with health polling and tree-kill stop"
```

---

## Task 7: probePort utility (TDD)

**Files:**
- Create: `tests/main/probe-port.test.ts`
- Create: `src/main/probe-port.ts`

A small utility used by `ServerManager` and main wiring to detect whether a TCP port is already in use.

- [ ] **Step 1: Write the failing test**

Create file `tests/main/probe-port.test.ts`:

```ts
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
```

- [ ] **Step 2: Run — verify it fails**

Run: `npm test -- probe-port`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create file `src/main/probe-port.ts`:

```ts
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
```

- [ ] **Step 4: Run — verify it passes**

Run: `npm test -- probe-port`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/main/probe-port.ts tests/main/probe-port.test.ts
git commit -m "feat(main): add probePort utility"
```

---

## Task 8: MetricsCollector (TDD)

**Files:**
- Create: `tests/main/metrics-collector.test.ts`
- Create: `src/main/metrics-collector.ts`

`MetricsCollector` polls `pidusage(pid)` and `nvidia-smi --query-gpu=...` once per second when attached to a pid. It emits a `MetricsSnapshot` to subscribers. If `nvidia-smi` fails the first time, GPU fields are set to `null` permanently for this session (no retry).

- [ ] **Step 1: Write the failing test**

Create file `tests/main/metrics-collector.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MetricsCollector } from '../../src/main/metrics-collector'
import type { MetricsSnapshot } from '@shared/types'

describe('MetricsCollector', () => {
  let snaps: MetricsSnapshot[]
  beforeEach(() => {
    snaps = []
  })

  it('emits a snapshot containing process and parsed GPU values', async () => {
    const pidusage = vi.fn().mockResolvedValue({ cpu: 17.5, memory: 6_500_000_000 })
    const nvidiaSmi = vi.fn().mockResolvedValue('5800, 24576, 73\n')

    const c = new MetricsCollector({ pidusage, nvidiaSmi, intervalMs: 0 })
    c.onTick((s) => snaps.push(s))
    c.attach(123)
    await c.tickOnce()

    expect(snaps).toHaveLength(1)
    expect(snaps[0]).toMatchObject({
      cpu: 17.5,
      rssBytes: 6_500_000_000,
      vramUsedBytes: 5800 * 1024 * 1024,
      vramTotalBytes: 24576 * 1024 * 1024,
      gpuUtil: 73
    })
  })

  it('reports nulls for GPU fields when nvidia-smi rejects, and stops retrying', async () => {
    const pidusage = vi.fn().mockResolvedValue({ cpu: 1, memory: 1 })
    const nvidiaSmi = vi.fn().mockRejectedValue(Object.assign(new Error('not found'), { code: 'ENOENT' }))

    const c = new MetricsCollector({ pidusage, nvidiaSmi, intervalMs: 0 })
    c.onTick((s) => snaps.push(s))
    c.attach(1)
    await c.tickOnce()
    await c.tickOnce()

    expect(snaps[0].vramUsedBytes).toBeNull()
    expect(snaps[0].gpuUtil).toBeNull()
    expect(nvidiaSmi).toHaveBeenCalledTimes(1) // skipped on second tick
  })

  it('reports null process fields when pidusage rejects', async () => {
    const pidusage = vi.fn().mockRejectedValue(new Error('no such pid'))
    const nvidiaSmi = vi.fn().mockResolvedValue('100, 200, 5\n')

    const c = new MetricsCollector({ pidusage, nvidiaSmi, intervalMs: 0 })
    c.onTick((s) => snaps.push(s))
    c.attach(1)
    await c.tickOnce()

    expect(snaps[0].cpu).toBeNull()
    expect(snaps[0].rssBytes).toBeNull()
    expect(snaps[0].gpuUtil).toBe(5)
  })

  it('detach() stops emitting and does not call probes', async () => {
    const pidusage = vi.fn().mockResolvedValue({ cpu: 1, memory: 1 })
    const nvidiaSmi = vi.fn().mockResolvedValue('1, 2, 3\n')

    const c = new MetricsCollector({ pidusage, nvidiaSmi, intervalMs: 0 })
    c.onTick((s) => snaps.push(s))
    c.attach(1)
    c.detach()
    await c.tickOnce()
    expect(snaps).toHaveLength(0)
    expect(pidusage).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run — verify it fails**

Run: `npm test -- metrics-collector`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create file `src/main/metrics-collector.ts`:

```ts
import type { MetricsSnapshot } from '@shared/types'

type PidusageFn = (pid: number) => Promise<{ cpu: number; memory: number }>
type NvidiaSmiFn = () => Promise<string>

export type MetricsCollectorDeps = {
  pidusage: PidusageFn
  nvidiaSmi: NvidiaSmiFn
  intervalMs?: number
}

export class MetricsCollector {
  private deps: Required<MetricsCollectorDeps>
  private pid: number | null = null
  private timer: NodeJS.Timeout | null = null
  private listeners = new Set<(s: MetricsSnapshot) => void>()
  private gpuDisabled = false

  constructor(deps: MetricsCollectorDeps) {
    this.deps = { intervalMs: 1000, ...deps }
  }

  onTick(cb: (s: MetricsSnapshot) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  attach(pid: number): void {
    this.pid = pid
    if (this.timer) clearInterval(this.timer)
    if (this.deps.intervalMs > 0) {
      this.timer = setInterval(() => void this.tickOnce(), this.deps.intervalMs)
    }
  }

  detach(): void {
    this.pid = null
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
  }

  async tickOnce(): Promise<void> {
    const pid = this.pid
    if (pid == null) return

    const [cpuMem, gpu] = await Promise.all([
      this.deps.pidusage(pid).catch(() => null),
      this.gpuDisabled ? Promise.resolve<null>(null) : this.deps.nvidiaSmi().catch((err) => {
        // Disable for the rest of the session on any failure
        this.gpuDisabled = true
        // Surface to a logger if attached — kept silent here
        void err
        return null
      })
    ])

    const snap: MetricsSnapshot = {
      cpu: cpuMem ? cpuMem.cpu : null,
      rssBytes: cpuMem ? cpuMem.memory : null,
      vramUsedBytes: null,
      vramTotalBytes: null,
      gpuUtil: null
    }

    if (typeof gpu === 'string') {
      // nvidia-smi --query-gpu=memory.used,memory.total,utilization.gpu --format=csv,noheader,nounits
      const first = gpu.split(/\r?\n/).find((l) => l.trim().length > 0)
      if (first) {
        const parts = first.split(',').map((s) => Number(s.trim()))
        if (parts.length >= 3 && parts.every((n) => Number.isFinite(n))) {
          snap.vramUsedBytes = parts[0] * 1024 * 1024
          snap.vramTotalBytes = parts[1] * 1024 * 1024
          snap.gpuUtil = parts[2]
        }
      }
    }

    for (const l of this.listeners) l(snap)
  }
}
```

- [ ] **Step 4: Run — verify all pass**

Run: `npm test -- metrics-collector`
Expected: PASS, 4 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/main/metrics-collector.ts tests/main/metrics-collector.test.ts
git commit -m "feat(main): add MetricsCollector with pidusage + nvidia-smi"
```

---

## Task 9: nvidia-smi shell adapter

**Files:**
- Create: `src/main/nvidia-smi.ts`

A tiny adapter that runs `nvidia-smi` and returns its stdout text. Kept as a separate module so `MetricsCollector` stays test-friendly. No tests — its only job is to shell out; it's exercised manually during smoke testing.

- [ ] **Step 1: Create the adapter**

Create file `src/main/nvidia-smi.ts`:

```ts
import { execFile } from 'node:child_process'

export function runNvidiaSmi(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'nvidia-smi',
      ['--query-gpu=memory.used,memory.total,utilization.gpu', '--format=csv,noheader,nounits'],
      { timeout: 2000 },
      (err, stdout) => {
        if (err) {
          reject(err)
        } else {
          resolve(stdout)
        }
      }
    )
  })
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/main/nvidia-smi.ts
git commit -m "feat(main): add nvidia-smi adapter"
```

---

## Task 10: IPC wiring + main entry composition

**Files:**
- Modify: `src/main/index.ts` (full rewrite)
- Create: `src/main/ipc.ts`

This task wires the modules together: instantiate `SettingsStore`, `ServerManager`, `MetricsCollector`; register IPC handlers; forward server status and metric ticks to the renderer; ensure clean shutdown on `before-quit`.

- [ ] **Step 1: Create the IPC wiring file**

Create file `src/main/ipc.ts`:

```ts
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
```

- [ ] **Step 2: Rewrite the main entry**

Replace `src/main/index.ts` with:

```ts
import { app, BrowserWindow } from 'electron'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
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
  spawn,
  fetch: (input, init) => fetch(input as string, init),
  probePort,
  treeKill: ((pid, sig, cb) => treeKill(pid, sig, cb)) as (
    pid: number,
    signal?: string,
    cb?: (err?: Error) => void
  ) => void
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
```

- [ ] **Step 3: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Smoke run**

Run: `npm run dev`
Expected: Window opens (still showing the bootstrap "Bootstrap successful." page — preload not exposed yet). No console errors. Close the window.

- [ ] **Step 5: Commit**

```bash
git add src/main/index.ts src/main/ipc.ts
git commit -m "feat(main): wire IPC handlers and lifecycle hooks"
```

---

## Task 11: Preload bridge

**Files:**
- Modify: `src/preload/index.ts` (full rewrite)

The preload exposes a strongly-typed `window.api` matching the `Api` type from shared types.

- [ ] **Step 1: Replace the preload**

Replace `src/preload/index.ts` with:

```ts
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
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/preload/index.ts
git commit -m "feat(preload): expose typed window.api bridge"
```

---

## Task 12: llama-client SSE parser (TDD)

**Files:**
- Create: `tests/renderer/llama-client.test.ts`
- Create: `src/renderer/src/llama-client.ts`

`llamaComplete()` posts to `/completion` with `stream: true` and yields tokens as they arrive. Returns running token count and elapsed time so the UI can show t/s. Must handle: chunked frames, partial frames spanning reads, server `stop` event, AbortController cancellation, network errors.

- [ ] **Step 1: Write the failing test**

Create file `tests/renderer/llama-client.test.ts`:

```ts
import { describe, it, expect, vi } from 'vitest'
import { llamaComplete } from '../../src/renderer/src/llama-client'

function makeStreamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c))
      controller.close()
    }
  })
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

describe('llamaComplete', () => {
  it('yields tokens parsed from SSE data frames', async () => {
    const chunks = [
      'data: {"content":"Hel"}\n\n',
      'data: {"content":"lo"}\n\n',
      'data: {"content":" world","stop":true}\n\n'
    ]
    const fetchFn = vi.fn().mockResolvedValue(makeStreamResponse(chunks))

    const out: string[] = []
    let done = false
    for await (const evt of llamaComplete({
      port: 8080,
      body: { prompt: 'hi' },
      fetchFn
    })) {
      if (evt.kind === 'token') out.push(evt.text)
      if (evt.kind === 'done') done = true
    }
    expect(out.join('')).toBe('Hello world')
    expect(done).toBe(true)
  })

  it('handles a frame that spans read boundaries', async () => {
    const chunks = [
      'data: {"content":"par',
      'tial"}\n\ndata: {"content":"!","stop":true}\n\n'
    ]
    const fetchFn = vi.fn().mockResolvedValue(makeStreamResponse(chunks))

    const out: string[] = []
    for await (const evt of llamaComplete({ port: 8080, body: { prompt: 'x' }, fetchFn })) {
      if (evt.kind === 'token') out.push(evt.text)
    }
    expect(out.join('')).toBe('partial!')
  })

  it('aborts the stream when the AbortSignal fires', async () => {
    const ctrl = new AbortController()
    const fetchFn = vi.fn().mockImplementation((_url, init) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // never close — caller will abort
          init?.signal?.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')))
        }
      })
      return Promise.resolve(new Response(stream, { status: 200 }))
    })

    const iter = llamaComplete({ port: 8080, body: { prompt: 'x' }, fetchFn, signal: ctrl.signal })
    queueMicrotask(() => ctrl.abort())
    const events: string[] = []
    try {
      for await (const evt of iter) events.push(evt.kind)
    } catch (err) {
      expect((err as Error).name).toBe('AbortError')
    }
  })

  it('surfaces a non-2xx response as a thrown error', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('boom', { status: 500 }))
    const iter = llamaComplete({ port: 8080, body: { prompt: 'x' }, fetchFn })
    await expect(async () => {
      for await (const _ of iter) void _
    }).rejects.toThrow(/500/)
  })
})
```

- [ ] **Step 2: Run — verify it fails**

Run: `npm test -- llama-client`
Expected: FAIL — module not found.

- [ ] **Step 3: Write the implementation**

Create file `src/renderer/src/llama-client.ts`:

```ts
export type LlamaCompleteEvent =
  | { kind: 'token'; text: string }
  | { kind: 'done' }

export type LlamaCompleteArgs = {
  port: number
  body: Record<string, unknown>
  signal?: AbortSignal
  fetchFn?: typeof fetch
}

export async function* llamaComplete(args: LlamaCompleteArgs): AsyncGenerator<LlamaCompleteEvent> {
  const fetchFn = args.fetchFn ?? fetch
  const res = await fetchFn(`http://127.0.0.1:${args.port}/completion`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...args.body, stream: true }),
    signal: args.signal
  })
  if (!res.ok) {
    throw new Error(`llama-server responded ${res.status}: ${await res.text().catch(() => '')}`)
  }
  if (!res.body) throw new Error('llama-server returned an empty body')

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let idx: number
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        const evt = parseFrame(frame)
        if (!evt) continue
        if (evt.text) yield { kind: 'token', text: evt.text }
        if (evt.stop) {
          yield { kind: 'done' }
          return
        }
      }
    }
    // Flush trailing frame, if any
    const last = parseFrame(buffer)
    if (last?.text) yield { kind: 'token', text: last.text }
    yield { kind: 'done' }
  } finally {
    reader.releaseLock()
  }
}

function parseFrame(frame: string): { text?: string; stop?: boolean } | null {
  const lines = frame.split(/\r?\n/)
  for (const line of lines) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (!payload) continue
    try {
      const obj = JSON.parse(payload) as { content?: string; stop?: boolean }
      return { text: obj.content, stop: obj.stop }
    } catch {
      return null
    }
  }
  return null
}
```

- [ ] **Step 4: Run — verify all pass**

Run: `npm test -- llama-client`
Expected: PASS, 4 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/llama-client.ts tests/renderer/llama-client.test.ts
git commit -m "feat(renderer): add SSE-based llama-server completion client"
```

---

## Task 13: Zustand store

**Files:**
- Create: `src/renderer/src/store.ts`

A single Zustand store holds the renderer state: settings, models, server status, params, sampling, metrics snapshot, in-flight response. The store is wired to `window.api` events on initialization.

- [ ] **Step 1: Create the store**

Create file `src/renderer/src/store.ts`:

```ts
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
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/src/store.ts
git commit -m "feat(renderer): add Zustand store and IPC event wiring"
```

---

## Task 14: SettingsModal component (TDD on enable/disable, then visual)

**Files:**
- Create: `tests/renderer/settings-modal.test.tsx`
- Create: `src/renderer/src/components/SettingsModal.tsx`

The modal collects `llama-server.exe` path and models directory. Both are required: the **Save** button is disabled until both are non-empty.

- [ ] **Step 1: Write the failing test**

Create file `tests/renderer/settings-modal.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsModal } from '../../src/renderer/src/components/SettingsModal'

beforeEach(() => {
  // Stub window.api so the component can call it
  ;(window as unknown as { api: unknown }).api = {
    dialog: {
      pickFile: vi.fn().mockResolvedValue('C:\\bin\\llama-server.exe'),
      pickFolder: vi.fn().mockResolvedValue('D:\\models')
    }
  }
})

describe('SettingsModal', () => {
  it('disables Save until both fields are filled', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<SettingsModal open initial={{ llamaServerPath: '', modelsDir: '' }} onSave={onSave} onCancel={() => {}} />)
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: /browse server/i }))
    // After picking the file, modelsDir is still empty → still disabled
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: /browse folder/i }))
    expect(screen.getByRole('button', { name: /save/i })).toBeEnabled()
  })

  it('calls onSave with the chosen paths', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <SettingsModal
        open
        initial={{ llamaServerPath: 'C:\\old.exe', modelsDir: 'D:\\old' }}
        onSave={onSave}
        onCancel={() => {}}
      />
    )
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(onSave).toHaveBeenCalledWith({
      llamaServerPath: 'C:\\old.exe',
      modelsDir: 'D:\\old'
    })
  })
})
```

You also need `@testing-library/user-event`. Add it as a dev dep:

Run: `npm install -D @testing-library/user-event`
Expected: installs.

- [ ] **Step 2: Run — verify it fails**

Run: `npm test -- settings-modal`
Expected: FAIL — component not found.

- [ ] **Step 3: Write the component**

Create file `src/renderer/src/components/SettingsModal.tsx`:

```tsx
import { useState } from 'react'

type Props = {
  open: boolean
  initial: { llamaServerPath: string; modelsDir: string }
  onSave: (v: { llamaServerPath: string; modelsDir: string }) => Promise<void>
  onCancel: () => void
}

export function SettingsModal({ open, initial, onSave, onCancel }: Props): JSX.Element | null {
  const [serverPath, setServerPath] = useState(initial.llamaServerPath)
  const [modelsDir, setModelsDir] = useState(initial.modelsDir)
  if (!open) return null

  const canSave = serverPath.trim().length > 0 && modelsDir.trim().length > 0

  async function pickServer(): Promise<void> {
    const p = await window.api.dialog.pickFile([{ name: 'llama-server', extensions: ['exe'] }])
    if (p) setServerPath(p)
  }
  async function pickFolder(): Promise<void> {
    const d = await window.api.dialog.pickFolder()
    if (d) setModelsDir(d)
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center">
      <div className="w-[520px] bg-neutral-900 border border-neutral-700 rounded-md p-5 space-y-4">
        <h2 className="text-lg font-semibold">Settings</h2>

        <div className="space-y-1">
          <label className="text-sm text-neutral-300">llama-server.exe path</label>
          <div className="flex gap-2">
            <input
              className="flex-1 bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm"
              value={serverPath}
              onChange={(e) => setServerPath(e.target.value)}
              placeholder="C:\tools\llama.cpp\llama-server.exe"
            />
            <button
              type="button"
              className="px-3 py-1 text-sm bg-neutral-700 rounded hover:bg-neutral-600"
              onClick={pickServer}
              aria-label="Browse server"
            >
              Browse…
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-sm text-neutral-300">Models folder</label>
          <div className="flex gap-2">
            <input
              className="flex-1 bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm"
              value={modelsDir}
              onChange={(e) => setModelsDir(e.target.value)}
              placeholder="D:\models"
            />
            <button
              type="button"
              className="px-3 py-1 text-sm bg-neutral-700 rounded hover:bg-neutral-600"
              onClick={pickFolder}
              aria-label="Browse folder"
            >
              Browse…
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            className="px-3 py-1 text-sm bg-neutral-800 rounded hover:bg-neutral-700"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            className="px-3 py-1 text-sm bg-blue-600 rounded hover:bg-blue-500 disabled:bg-neutral-700 disabled:opacity-50"
            onClick={() => onSave({ llamaServerPath: serverPath, modelsDir })}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Run — verify it passes**

Run: `npm test -- settings-modal`
Expected: PASS, 2 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/SettingsModal.tsx tests/renderer/settings-modal.test.tsx package.json package-lock.json
git commit -m "feat(renderer): add SettingsModal with file/folder pickers"
```

---

## Task 15: MetricsBar component (TDD)

**Files:**
- Create: `tests/renderer/metrics-bar.test.tsx`
- Create: `src/renderer/src/components/MetricsBar.tsx`

`MetricsBar` formats a `MetricsSnapshot` + live t/s + current model name into a single row. Missing values render as `—` or `N/A`.

- [ ] **Step 1: Write the failing test**

Create file `tests/renderer/metrics-bar.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MetricsBar } from '../../src/renderer/src/components/MetricsBar'

describe('MetricsBar', () => {
  it('formats CPU/RAM/VRAM/GPU and t/s', () => {
    render(
      <MetricsBar
        modelName="llama3-8b-q4"
        liveTokensPerSec={42.34}
        snap={{
          cpu: 18.2,
          rssBytes: 6_200_000_000,
          vramUsedBytes: 5_800_000_000,
          vramTotalBytes: 24_000_000_000,
          gpuUtil: 73
        }}
      />
    )
    expect(screen.getByText(/llama3-8b-q4/)).toBeInTheDocument()
    expect(screen.getByText(/42\.3 t\/s/)).toBeInTheDocument()
    expect(screen.getByText(/CPU 18\.2%/)).toBeInTheDocument()
    expect(screen.getByText(/RAM 5\.8 GB/)).toBeInTheDocument() // 6_200_000_000 bytes ≈ 5.77 GB
    expect(screen.getByText(/VRAM 5\.4\/22\.4 GB/)).toBeInTheDocument()
    expect(screen.getByText(/GPU 73%/)).toBeInTheDocument()
  })

  it('shows N/A for missing GPU values and dash for unset model/tps', () => {
    render(
      <MetricsBar
        modelName={null}
        liveTokensPerSec={null}
        snap={{
          cpu: null,
          rssBytes: null,
          vramUsedBytes: null,
          vramTotalBytes: null,
          gpuUtil: null
        }}
      />
    )
    expect(screen.getByText(/Model —/)).toBeInTheDocument()
    expect(screen.getByText(/— t\/s/)).toBeInTheDocument()
    expect(screen.getByText(/CPU —/)).toBeInTheDocument()
    expect(screen.getByText(/RAM —/)).toBeInTheDocument()
    expect(screen.getByText(/VRAM N\/A/)).toBeInTheDocument()
    expect(screen.getByText(/GPU N\/A/)).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run — verify it fails**

Run: `npm test -- metrics-bar`
Expected: FAIL — component not found.

- [ ] **Step 3: Write the component**

Create file `src/renderer/src/components/MetricsBar.tsx`:

```tsx
import type { MetricsSnapshot } from '@shared/types'

type Props = {
  modelName: string | null
  liveTokensPerSec: number | null
  snap: MetricsSnapshot | null
}

export function MetricsBar({ modelName, liveTokensPerSec, snap }: Props): JSX.Element {
  return (
    <div className="border-t border-neutral-800 bg-neutral-900 px-3 py-1 text-xs flex gap-4 items-center">
      <span>Model {modelName ?? '—'}</span>
      <Sep />
      <span>{liveTokensPerSec == null ? '— t/s' : `${liveTokensPerSec.toFixed(1)} t/s`}</span>
      <Sep />
      <span>CPU {snap?.cpu == null ? '—' : `${snap.cpu.toFixed(1)}%`}</span>
      <Sep />
      <span>RAM {snap?.rssBytes == null ? '—' : formatBytes(snap.rssBytes)}</span>
      <Sep />
      <span>
        VRAM{' '}
        {snap == null || snap.vramUsedBytes == null || snap.vramTotalBytes == null
          ? 'N/A'
          : `${formatBytes(snap.vramUsedBytes)}/${formatBytes(snap.vramTotalBytes)}`}
      </span>
      <Sep />
      <span>GPU {snap?.gpuUtil == null ? 'N/A' : `${snap.gpuUtil}%`}</span>
    </div>
  )
}

function Sep(): JSX.Element {
  return <span className="text-neutral-600">|</span>
}

function formatBytes(n: number): string {
  const gb = n / 1024 ** 3
  if (gb >= 1) return `${gb.toFixed(1)} GB`
  const mb = n / 1024 ** 2
  return `${mb.toFixed(0)} MB`
}
```

- [ ] **Step 4: Run — verify it passes**

Run: `npm test -- metrics-bar`
Expected: PASS, 2 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/MetricsBar.tsx tests/renderer/metrics-bar.test.tsx
git commit -m "feat(renderer): add MetricsBar with formatted resource display"
```

---

## Task 16: ServerControls component

**Files:**
- Create: `src/renderer/src/components/ServerControls.tsx`

The header strip: status indicator dot, Start/Stop, Settings entry. No tests — pure visual.

- [ ] **Step 1: Create the component**

Create file `src/renderer/src/components/ServerControls.tsx`:

```tsx
import type { ServerStatus } from '@shared/types'

type Props = {
  status: ServerStatus
  canStart: boolean
  onStart: () => void
  onStop: () => void
  onOpenSettings: () => void
}

export function ServerControls({ status, canStart, onStart, onStop, onOpenSettings }: Props): JSX.Element {
  const dot = colourFor(status.state)
  const label = labelFor(status)
  const isRunning = status.state === 'running'
  const isStarting = status.state === 'starting'

  return (
    <div className="flex items-center justify-between px-3 py-2 border-b border-neutral-800 bg-neutral-900">
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="text-sm px-2 py-1 rounded hover:bg-neutral-800"
          onClick={onOpenSettings}
        >
          ⚙ Settings
        </button>
        <span className="text-neutral-700">|</span>
        <span className={`inline-flex items-center gap-2 text-sm`}>
          <span className={`inline-block w-2 h-2 rounded-full ${dot}`} aria-hidden />
          Server: {label}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!canStart || isRunning || isStarting}
          className="text-sm px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:bg-neutral-700 disabled:opacity-50"
          onClick={onStart}
        >
          ▶ Start
        </button>
        <button
          type="button"
          disabled={!isRunning && !isStarting}
          className="text-sm px-3 py-1 rounded bg-red-600 hover:bg-red-500 disabled:bg-neutral-700 disabled:opacity-50"
          onClick={onStop}
        >
          ■ Stop
        </button>
      </div>
    </div>
  )
}

function labelFor(s: ServerStatus): string {
  switch (s.state) {
    case 'stopped': return 'stopped'
    case 'starting': return 'starting…'
    case 'running': return `running (port ${s.port})`
    case 'error': return `error — ${s.message}`
  }
}

function colourFor(state: ServerStatus['state']): string {
  switch (state) {
    case 'stopped': return 'bg-neutral-500'
    case 'starting': return 'bg-amber-400 animate-pulse'
    case 'running': return 'bg-emerald-500'
    case 'error': return 'bg-red-500'
  }
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/src/components/ServerControls.tsx
git commit -m "feat(renderer): add ServerControls header"
```

---

## Task 17: ModelSidebar component

**Files:**
- Create: `src/renderer/src/components/ModelSidebar.tsx`

Left column: scrollable model list (top), server-launch params (bottom). Each model row shows name + size. Selected row is highlighted.

- [ ] **Step 1: Create the component**

Create file `src/renderer/src/components/ModelSidebar.tsx`:

```tsx
import type { ModelInfo, ServerParams } from '@shared/types'

type Props = {
  models: ModelInfo[]
  selectedPath: string | null
  onSelect: (path: string) => void
  modelsDir: string
  params: ServerParams
  onParamChange: (p: Partial<ServerParams>) => void
  disabledByRunning: boolean
}

export function ModelSidebar({
  models,
  selectedPath,
  onSelect,
  modelsDir,
  params,
  onParamChange,
  disabledByRunning
}: Props): JSX.Element {
  return (
    <aside className="w-64 border-r border-neutral-800 flex flex-col">
      <div className="px-3 py-2 text-xs text-neutral-400 border-b border-neutral-800">Models</div>
      <div className="flex-1 overflow-y-auto">
        {models.length === 0 ? (
          <div className="p-3 text-xs text-neutral-500">
            {modelsDir
              ? `No GGUF files found in ${modelsDir}`
              : 'Set the models folder in Settings'}
          </div>
        ) : (
          <ul className="text-sm">
            {models.map((m) => (
              <li key={m.path}>
                <button
                  type="button"
                  onClick={() => onSelect(m.path)}
                  className={`w-full text-left px-3 py-1.5 hover:bg-neutral-800 ${
                    selectedPath === m.path ? 'bg-neutral-800' : ''
                  }`}
                >
                  <div className="truncate">{m.name}</div>
                  <div className="text-[10px] text-neutral-500">{formatGB(m.sizeBytes)}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-neutral-800 p-3 space-y-2 text-xs">
        <div className="text-neutral-400">Server params</div>
        <ParamRow
          label="-ngl"
          value={params.ngl}
          disabled={disabledByRunning}
          onChange={(n) => onParamChange({ ngl: n })}
        />
        <ParamRow
          label="--ctx-size"
          value={params.ctxSize}
          disabled={disabledByRunning}
          onChange={(n) => onParamChange({ ctxSize: n })}
        />
        <ParamRow
          label="--port"
          value={params.port}
          disabled={disabledByRunning}
          onChange={(n) => onParamChange({ port: n })}
        />
      </div>
    </aside>
  )
}

function ParamRow(props: {
  label: string
  value: number
  disabled: boolean
  onChange: (n: number) => void
}): JSX.Element {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-neutral-400">{props.label}</span>
      <input
        type="number"
        disabled={props.disabled}
        className="w-24 bg-neutral-800 border border-neutral-700 rounded px-1 py-0.5 text-right disabled:opacity-50"
        value={props.value}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n)) props.onChange(n)
        }}
      />
    </label>
  )
}

function formatGB(b: number): string {
  return `${(b / 1024 ** 3).toFixed(2)} GB`
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/src/components/ModelSidebar.tsx
git commit -m "feat(renderer): add ModelSidebar with model list and server params"
```

---

## Task 18: Playground component (TDD on enable/disable, then visual)

**Files:**
- Create: `tests/renderer/playground.test.tsx`
- Create: `src/renderer/src/components/Playground.tsx`

Center column: system prompt, prompt, response, sampling section. Send is disabled when server isn't running. Stop is disabled when not streaming. Includes a collapsible "Advanced" section.

- [ ] **Step 1: Write the failing test**

Create file `tests/renderer/playground.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Playground } from '../../src/renderer/src/components/Playground'
import { DEFAULT_SAMPLING } from '@shared/types'

const noop = vi.fn()
const baseProps = {
  systemPrompt: '',
  prompt: '',
  responseText: '',
  isStreaming: false,
  sampling: DEFAULT_SAMPLING,
  onSystemPromptChange: noop,
  onPromptChange: noop,
  onSamplingChange: noop,
  onSend: noop,
  onStop: noop
}

describe('Playground', () => {
  it('disables Send when server is not running', () => {
    render(<Playground {...baseProps} canSend={false} />)
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled()
  })

  it('enables Send when server is running and disables Stop when not streaming', () => {
    render(<Playground {...baseProps} canSend />)
    expect(screen.getByRole('button', { name: /send/i })).toBeEnabled()
    expect(screen.getByRole('button', { name: /stop/i })).toBeDisabled()
  })

  it('disables Send while streaming and enables Stop', () => {
    render(<Playground {...baseProps} canSend isStreaming />)
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /stop/i })).toBeEnabled()
  })
})
```

- [ ] **Step 2: Run — verify it fails**

Run: `npm test -- playground`
Expected: FAIL — component not found.

- [ ] **Step 3: Write the component**

Create file `src/renderer/src/components/Playground.tsx`:

```tsx
import { useState } from 'react'
import type { SamplingParams } from '@shared/types'

type Props = {
  systemPrompt: string
  prompt: string
  responseText: string
  isStreaming: boolean
  canSend: boolean
  sampling: SamplingParams
  onSystemPromptChange: (s: string) => void
  onPromptChange: (s: string) => void
  onSamplingChange: (p: Partial<SamplingParams>) => void
  onSend: () => void
  onStop: () => void
}

export function Playground(p: Props): JSX.Element {
  const [advancedOpen, setAdvancedOpen] = useState(false)

  return (
    <div className="flex-1 flex flex-col p-4 gap-3 overflow-y-auto">
      <Section label="System Prompt">
        <textarea
          className="w-full h-16 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm"
          value={p.systemPrompt}
          onChange={(e) => p.onSystemPromptChange(e.target.value)}
        />
      </Section>

      <Section label="Prompt">
        <div className="flex gap-2">
          <textarea
            className="flex-1 h-24 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm"
            value={p.prompt}
            onChange={(e) => p.onPromptChange(e.target.value)}
          />
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={!p.canSend || p.isStreaming}
              className="px-3 py-1 text-sm rounded bg-blue-600 hover:bg-blue-500 disabled:bg-neutral-700 disabled:opacity-50"
              onClick={p.onSend}
            >
              Send
            </button>
            <button
              type="button"
              disabled={!p.isStreaming}
              className="px-3 py-1 text-sm rounded bg-neutral-700 hover:bg-neutral-600 disabled:opacity-50"
              onClick={p.onStop}
            >
              Stop
            </button>
          </div>
        </div>
      </Section>

      <Section label="Response">
        <pre className="min-h-[12rem] whitespace-pre-wrap bg-neutral-900 border border-neutral-700 rounded p-2 text-sm">
          {p.responseText || (p.isStreaming ? '…' : '')}
        </pre>
      </Section>

      <Section label="Sampling">
        <div className="grid grid-cols-3 gap-3 text-sm">
          <Num label="temp" value={p.sampling.temp} onChange={(v) => p.onSamplingChange({ temp: v })} step={0.05} />
          <Num label="top_p" value={p.sampling.topP} onChange={(v) => p.onSamplingChange({ topP: v })} step={0.01} />
          <Num
            label="max_tokens"
            value={p.sampling.maxTokens}
            onChange={(v) => p.onSamplingChange({ maxTokens: v })}
            step={1}
          />
        </div>
        <button
          type="button"
          className="mt-2 text-xs text-neutral-400 hover:text-neutral-200"
          onClick={() => setAdvancedOpen((s) => !s)}
        >
          {advancedOpen ? '▾' : '▸'} Advanced
        </button>
        {advancedOpen && (
          <div className="grid grid-cols-3 gap-3 text-sm mt-2">
            <Num label="top_k" value={p.sampling.topK ?? 40} onChange={(v) => p.onSamplingChange({ topK: v })} step={1} />
            <Num label="min_p" value={p.sampling.minP ?? 0.05} onChange={(v) => p.onSamplingChange({ minP: v })} step={0.01} />
            <Num label="repeat_penalty" value={p.sampling.repeatPenalty ?? 1.1} onChange={(v) => p.onSamplingChange({ repeatPenalty: v })} step={0.01} />
            <Num label="presence_penalty" value={p.sampling.presencePenalty ?? 0} onChange={(v) => p.onSamplingChange({ presencePenalty: v })} step={0.01} />
            <Num label="frequency_penalty" value={p.sampling.frequencyPenalty ?? 0} onChange={(v) => p.onSamplingChange({ frequencyPenalty: v })} step={0.01} />
            <Num label="seed" value={p.sampling.seed ?? -1} onChange={(v) => p.onSamplingChange({ seed: v })} step={1} />
          </div>
        )}
      </Section>
    </div>
  )
}

function Section({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return (
    <div>
      <div className="text-xs text-neutral-400 mb-1">{label}</div>
      {children}
    </div>
  )
}

function Num({
  label,
  value,
  onChange,
  step
}: {
  label: string
  value: number
  onChange: (n: number) => void
  step: number
}): JSX.Element {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-neutral-400">{label}</span>
      <input
        type="number"
        step={step}
        className="w-24 bg-neutral-900 border border-neutral-700 rounded px-1 py-0.5 text-right"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n)) onChange(n)
        }}
      />
    </label>
  )
}
```

- [ ] **Step 4: Run — verify it passes**

Run: `npm test -- playground`
Expected: PASS, 3 tests passed.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/components/Playground.tsx tests/renderer/playground.test.tsx
git commit -m "feat(renderer): add Playground with sampling controls"
```

---

## Task 19: Compose App.tsx (full UI integration)

**Files:**
- Modify: `src/renderer/src/App.tsx` (full rewrite)

Wire all components together. Drive Settings modal on first run. Persist sampling + system prompt on every change (debounced via plain JS — keep simple, no library). Hook the Send button into `llamaComplete`.

- [ ] **Step 1: Rewrite App.tsx**

Replace `src/renderer/src/App.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react'
import { ServerControls } from './components/ServerControls'
import { ModelSidebar } from './components/ModelSidebar'
import { Playground } from './components/Playground'
import { MetricsBar } from './components/MetricsBar'
import { SettingsModal } from './components/SettingsModal'
import { useStore, installSubscriptions } from './store'
import { llamaComplete } from './llama-client'

export default function App(): JSX.Element {
  const s = useStore()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [stderrModal, setStderrModal] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    installSubscriptions()
    void (async () => {
      await s.refreshSettings()
      const cur = await window.api.settings.get()
      if (!cur.llamaServerPath || !cur.modelsDir) {
        setSettingsOpen(true)
      } else {
        await s.refreshModels()
      }
    })()
  }, [])

  // React to error transitions to surface stderr
  useEffect(() => {
    if (s.serverStatus.state === 'error') {
      setErrorBanner(s.serverStatus.message)
      if (s.serverStatus.stderrTail) setStderrModal(s.serverStatus.stderrTail)
    } else if (s.serverStatus.state === 'running') {
      setErrorBanner(null)
    }
  }, [s.serverStatus])

  // Persist last-used (sampling + systemPrompt) when they change
  useEffect(() => {
    if (!s.settings) return
    const t = setTimeout(() => {
      void window.api.settings.set({
        lastUsed: {
          ...s.settings!.lastUsed,
          sampling: s.sampling,
          systemPrompt: s.systemPrompt
        }
      })
    }, 250)
    return () => clearTimeout(t)
  }, [s.sampling, s.systemPrompt])

  async function handleSend(): Promise<void> {
    if (s.serverStatus.state !== 'running') return
    const port = s.serverStatus.port
    abortRef.current = new AbortController()
    s.beginStream()
    try {
      for await (const evt of llamaComplete({
        port,
        signal: abortRef.current.signal,
        body: {
          prompt: composePrompt(s.systemPrompt, s.prompt),
          temperature: s.sampling.temp,
          top_p: s.sampling.topP,
          n_predict: s.sampling.maxTokens,
          top_k: s.sampling.topK,
          min_p: s.sampling.minP,
          repeat_penalty: s.sampling.repeatPenalty,
          presence_penalty: s.sampling.presencePenalty,
          frequency_penalty: s.sampling.frequencyPenalty,
          seed: s.sampling.seed,
          mirostat: s.sampling.mirostat,
          stop: s.sampling.stop
        }
      })) {
        if (evt.kind === 'token') s.appendToken(evt.text)
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        s.appendToken(`\n[stream error: ${(err as Error).message}]`)
      } else {
        s.appendToken('\n(stopped by user)')
      }
    } finally {
      s.endStream()
      abortRef.current = null
    }
  }

  function handleStop(): void {
    abortRef.current?.abort()
  }

  async function handleStartServer(): Promise<void> {
    setErrorBanner(null)
    setStderrModal(null)
    try {
      await s.startServer()
    } catch (err) {
      setErrorBanner((err as Error).message)
    }
  }

  async function handleSaveSettings(v: { llamaServerPath: string; modelsDir: string }): Promise<void> {
    await window.api.settings.set(v)
    setSettingsOpen(false)
    await s.refreshSettings()
    await s.refreshModels()
  }

  const isRunning = s.serverStatus.state === 'running'
  const modelName = s.selectedModelPath
    ? (s.models.find((m) => m.path === s.selectedModelPath)?.name ?? null)
    : null

  return (
    <div className="h-screen flex flex-col">
      <ServerControls
        status={s.serverStatus}
        canStart={!!s.selectedModelPath}
        onStart={handleStartServer}
        onStop={() => void s.stopServer()}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      {errorBanner && (
        <div className="bg-red-900/40 border-b border-red-700 text-red-200 text-sm px-3 py-1 flex items-center justify-between">
          <span>{errorBanner}</span>
          {stderrModal && (
            <button
              type="button"
              className="text-xs underline"
              onClick={() => setStderrModal(stderrModal)}
            >
              View log
            </button>
          )}
        </div>
      )}

      <div className="flex-1 flex overflow-hidden">
        <ModelSidebar
          models={s.models}
          selectedPath={s.selectedModelPath}
          onSelect={s.setSelectedModel}
          modelsDir={s.settings?.modelsDir ?? ''}
          params={s.serverParams}
          onParamChange={s.setServerParams}
          disabledByRunning={isRunning || s.serverStatus.state === 'starting'}
        />

        <Playground
          systemPrompt={s.systemPrompt}
          prompt={s.prompt}
          responseText={s.responseText}
          isStreaming={s.isStreaming}
          canSend={isRunning}
          sampling={s.sampling}
          onSystemPromptChange={s.setSystemPrompt}
          onPromptChange={s.setPrompt}
          onSamplingChange={s.setSampling}
          onSend={() => void handleSend()}
          onStop={handleStop}
        />
      </div>

      <MetricsBar modelName={modelName} liveTokensPerSec={s.liveTokensPerSec} snap={s.metrics} />

      {settingsOpen && (
        <SettingsModal
          open={settingsOpen}
          initial={{
            llamaServerPath: s.settings?.llamaServerPath ?? '',
            modelsDir: s.settings?.modelsDir ?? ''
          }}
          onSave={handleSaveSettings}
          onCancel={() => {
            // Allow cancel only if both are already set
            if (s.settings?.llamaServerPath && s.settings.modelsDir) setSettingsOpen(false)
          }}
        />
      )}

      {stderrModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center">
          <div className="w-[680px] bg-neutral-900 border border-neutral-700 rounded p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">Server log (stderr tail)</h2>
              <button type="button" className="text-xs px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700" onClick={() => setStderrModal(null)}>
                Close
              </button>
            </div>
            <pre className="text-xs whitespace-pre-wrap max-h-[60vh] overflow-y-auto bg-neutral-950 p-2 rounded">
              {stderrModal}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}

function composePrompt(systemPrompt: string, userPrompt: string): string {
  if (!systemPrompt.trim()) return userPrompt
  return `${systemPrompt}\n\n${userPrompt}`
}
```

- [ ] **Step 2: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Run all tests**

Run: `npm test`
Expected: ALL PASS.

- [ ] **Step 4: Smoke run dev**

Run: `npm run dev`
Expected: Window opens. If first run: Settings modal forced open. Cancel is non-functional until both fields filled. Close window.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/App.tsx
git commit -m "feat(renderer): compose App with full UI integration and streaming"
```

---

## Task 20: Manual smoke test

**Files:** none (validation only)

This is the v1 acceptance pass. No automation; the engineer runs the app end-to-end against a real `llama-server.exe` and a real GGUF model.

- [ ] **Step 1: Pre-requisites checklist**

Verify:
- `llama-server.exe` exists locally (e.g. `C:\tools\llama.cpp\llama-server.exe`)
- At least one `.gguf` model file exists (e.g. `D:\models\<model>.gguf`)
- `nvidia-smi` is available on PATH (run `nvidia-smi` from a terminal — should print a table). If not, GPU panel will show N/A; that's expected.

- [ ] **Step 2: Run the app**

Run: `npm run dev`
Expected: Window opens. Settings modal appears (since electron-store has no values for this app yet).

- [ ] **Step 3: First-run setup**

Set `llama-server.exe` path via Browse. Set models folder via Browse. Save.
Expected: Modal closes. Sidebar populates with `.gguf` files.

- [ ] **Step 4: Start server**

Click a model row. Click ▶ Start.
Expected: Status indicator dot turns amber (starting), then green (running) within 30s. Metrics bar starts updating each second. CPU/RAM populate; if NVIDIA, VRAM/GPU populate.

- [ ] **Step 5: Send a prompt**

Type "Say hi in one short sentence." into the prompt field. Click Send.
Expected: Response streams token-by-token into the response area. `t/s` field in metrics bar updates in real time.

- [ ] **Step 6: Stop mid-stream**

Send a longer prompt ("Write a 500-word story about a turtle."). Click Stop after a few tokens.
Expected: Stream halts. `(stopped by user)` appears at the end of the partial response.

- [ ] **Step 7: Stop server, change model, restart**

Click ■ Stop. Confirm status returns to `stopped` and metrics blank out. Select a different model. Click ▶ Start.
Expected: New server starts on the chosen model. (Watch Task Manager — only one `llama-server.exe` should be running at any time.)

- [ ] **Step 8: Restart the app, confirm persistence**

Close the app. Run `npm run dev` again.
Expected: Settings modal does NOT auto-open. Sidebar populates immediately. Last-used parameters and system prompt are preserved.

- [ ] **Step 9: Negative case — bad llama-server path**

Open Settings. Set `llama-server.exe` path to a nonexistent file (e.g. `C:\bogus.exe`). Save. Try Start.
Expected: Status flips to `error`. Banner shows the message; "View log" reveals stderr/exit info.

- [ ] **Step 10: Negative case — port collision**

Manually start an HTTP server on port 8080 (e.g. `python -m http.server 8080` in another terminal). Try Start.
Expected: Banner shows "Port 8080 is in use" and the spawn does not happen. Stop the manual server before continuing.

- [ ] **Step 11: Document findings**

If any step failed, file an issue or note in `docs/superpowers/specs/2026-05-09-llama-electron-app-design.md` under a new "v1 known issues" appendix and follow up.

- [ ] **Step 12: Commit (only if any docs were updated; otherwise skip)**

```bash
git add docs/
git commit -m "docs: capture v1 smoke test findings"
```

---

## Self-review (already performed, kept for transparency)

- **Spec coverage:** Every section of the spec is exercised by a task: architecture (Tasks 10–11), UI layout (Tasks 14–19), modules (Tasks 4–9), data flows (Tasks 4–6, 10, 12, 19), error handling (Tasks 6, 19; smoke Steps 9–10), persistence (Task 4 + Task 19's last-used effect), project structure & stack (Task 1), testing (Tasks 4–8, 12, 14–15, 18). Out-of-scope items (chat history, presets, multi-instance, macOS) are correctly absent.
- **Placeholders:** None remaining.
- **Type consistency:** `Settings`, `ServerStatus`, `MetricsSnapshot`, `ServerParams`, `SamplingParams`, `ModelInfo`, `Api`, `StartServerArgs` are defined once in `src/shared/types.ts` (Task 2) and used throughout. Method names (`refreshSettings`, `refreshModels`, `setSelectedModel`, `setServerParams`, `setSampling`, `startServer`, `stopServer`, `beginStream`, `appendToken`, `endStream`, `resetResponse`) are consistent between store, App, and components.
- **Channel names** (`settings:get/set`, `models:list`, `server:start/stop`, `server:status`, `metrics:tick`, `dialog:pickFile/pickFolder`) match between preload, ipc.ts, and store.
