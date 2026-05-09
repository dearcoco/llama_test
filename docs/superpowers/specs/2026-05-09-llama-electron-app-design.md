# llama.cpp Local Model Playground — Design Spec

- **Date:** 2026-05-09
- **Target OS (v1):** Windows 11 only
- **Stack:** Electron + Node.js + TypeScript + React

## 1. Goal

Build a desktop playground for running local GGUF models via `llama.cpp`'s `llama-server`. The app loads a chosen model into a child `llama-server` process, sends single-shot prompts, streams the response, and surfaces token-throughput and process/GPU resource usage in real time. v1 is intended for R&D — comparing models, tuning server and sampling parameters, observing resource behaviour.

### In scope (v1)

- Model loading UI (folder scan + selection)
- llama-server parameter editor (basic + collapsible advanced)
- Prompt → streaming response screen (single-shot, no chat history)
- Live display of: current model, token speed, process CPU/RAM, NVIDIA GPU/VRAM

### Explicitly out of scope (v1)

- Chat/conversation history (multi-turn, persisted sessions)
- Parameter presets (named, saved configurations)
- Multiple llama-server instances simultaneously
- macOS / Linux packaging
- Auto-download of `llama-server` binary
- Telemetry, auto-update

## 2. Architecture

Three processes:

```
┌─────────────────────┐         ┌────────────────────────┐
│  Electron Renderer  │  HTTP/  │  llama-server.exe      │
│   (React + TS)      │◄──SSE──►│  (child process)       │
│   - Playground UI   │         │  - HTTP 127.0.0.1:8080 │
│   - Metrics dash    │         │  - /completion (SSE)   │
└─────────┬───────────┘         │  - /metrics            │
          │ IPC                 │  - /health, /props     │
          ▼                     └────────▲───────────────┘
┌─────────────────────┐                  │
│  Electron Main      │ spawn/kill/watch │
│   (Node.js + TS)    │──────────────────┘
│   - ServerManager   │
│   - ModelScanner    │ pidusage / nvidia-smi
│   - MetricsCollector│──────► (out-of-process probes)
│   - SettingsStore   │
└─────────────────────┘
```

### Process responsibilities

- **Main process** — owns process lifecycle (spawn/kill llama-server), model folder scanning, settings persistence, OS/GPU metric polling. No in-process inference.
- **Renderer (React)** — UI. Talks to `llama-server` directly over HTTP+SSE for prompt/response. Talks to main only via IPC for: server start/stop, model list, metrics push.
- **llama-server** — actual inference. Always bound to `127.0.0.1` (no external exposure).

### Why this shape

- Streaming path is shortest (renderer → llama-server) → token-speed measurement is most accurate, and SSE is debuggable in DevTools.
- Main process owns "process + OS resources" cleanly; renderer owns UI.
- `llama-server` is treated as a swappable external binary — easy to upgrade llama.cpp.

## 3. UI Layout

Single-screen Playground. No tabs/routes.

```
┌────────────────────────────────────────────────────────────────┐
│  ⚙ Settings   |   ◉ Server: stopped       [▶ Start] [■ Stop]  │  Header
├──────────┬─────────────────────────────────────────────────────┤
│          │                                                     │
│  Models  │   ┌─ System Prompt ─────────────────────────────┐  │
│ (sidebar)│   │ You are a helpful assistant...              │  │
│          │   └─────────────────────────────────────────────┘  │
│ ┌──────┐ │                                                     │
│ │ Q4_K │ │   ┌─ Prompt ──────────────────────────────┐ [Send]│
│ │ Q5_K │ │   │                                       │ [Stop]│
│ │ ...  │ │   └───────────────────────────────────────┘       │
│ └──────┘ │                                                     │
│          │   ┌─ Response ──────────────────────────────────┐  │
│ ━━━━━━━━ │   │ (streaming output ...)                      │  │
│ Server   │   │                                              │  │
│ Params   │   └─────────────────────────────────────────────┘  │
│ ┌──────┐ │                                                     │
│ │ ngl  │ │   ┌─ Sampling (collapsible: advanced) ──────────┐ │
│ │ ctx  │ │   │ temp [0.8]  top_p [0.95]  max_tokens [512] │  │
│ │ port │ │   │ ▸ Advanced (top_k, min_p, repeat_penalty…) │  │
│ └──────┘ │   └─────────────────────────────────────────────┘  │
│          │                                                     │
├──────────┴─────────────────────────────────────────────────────┤
│ Model: llama3-8b-q4 | 42.3 t/s | CPU 18% | RAM 6.2GB |        │  Metrics bar
│                       VRAM 5.8/24GB | GPU 73%                  │
└────────────────────────────────────────────────────────────────┘
```

### Areas

- **Header** — Settings entry, server status indicator (`stopped` / `starting` / `running` / `error`), Start/Stop buttons.
- **Left sidebar (top)** — GGUF model list (folder scan). Click to select; Start spawns server with the selected model.
- **Left sidebar (bottom)** — Server-launch parameters: `-ngl`, `--ctx-size`, `--port`.
- **Center** — System prompt, prompt, response, sampling options. Response streams; `[Stop]` aborts mid-generation.
- **Metrics bar (always visible, single row)** — Token speed, process CPU/RAM, NVIDIA GPU/VRAM. Polled every 1s.
- **Settings modal** — `llama-server.exe` path, models directory. Forced open on first run if either is empty.

### Parameter exposure (decided: minimal + collapsible advanced)

- **Server-launch (basic)**: `--n-gpu-layers`, `--ctx-size`, `--port`
- **Server-launch (advanced, future expansion)**: `--threads`, `--batch-size`, `--ubatch-size`, `--flash-attn`, `--mlock`, `--no-mmap`, rope settings
- **Per-request sampling (basic)**: `temperature`, `top_p`, `max_tokens`, `stop`, system prompt
- **Per-request sampling (advanced)**: `top_k`, `min_p`, `repeat_penalty`, `presence_penalty`, `frequency_penalty`, `seed`, `mirostat`

## 4. Modules

### Main (`src/main/`)

| Module | Responsibility | Key deps |
|---|---|---|
| `ServerManager` | spawn/kill `llama-server.exe`, capture stdout/stderr, poll `/health`, expose state machine `stopped → starting → running → error` | `child_process`, `tree-kill` |
| `ModelScanner` | List `*.gguf` files in models directory with size/mtime | `node:fs/promises` |
| `MetricsCollector` | 1s interval: `pidusage(pid)` + `nvidia-smi --query-gpu=...` parse → unified snapshot | `pidusage`, `child_process` |
| `SettingsStore` | Persist `llamaServerPath`, `modelsDir`, last-used params | `electron-store` |

### Renderer (`src/renderer/`)

| Component | Responsibility |
|---|---|
| `ServerControls` | Header — status indicator, Start/Stop, Settings entry |
| `ModelSidebar` | Model list + server-launch param editor |
| `Playground` | System prompt, prompt, streaming response, sampling options |
| `MetricsBar` | Single-row metrics display |
| `SettingsModal` | `llama-server.exe` path + models directory |

State management: a single Zustand store holding server state, selected model, params, metrics snapshot, in-flight request handle.

### IPC channels

```
renderer → main (invoke):
  - settings:get / settings:set
  - models:list                          // scan models directory
  - server:start({ modelPath, params })
  - server:stop()

main → renderer (event):
  - server:status   ({ state, port, error? })
  - metrics:tick    ({ cpu, rss, vram, gpuUtil, ... })
```

Prompt/response is **not** routed through IPC — renderer talks to `llama-server` directly via `fetch` + SSE.

## 5. Data Flow

### Flow 1 — First run / settings

```
App boot → SettingsStore.load()
  ├─ llamaServerPath empty → force Settings modal
  └─ modelsDir empty       → force Settings modal
  → user fills in → save → modal closes
  → ModelScanner.list(modelsDir) → sidebar populated
```

### Flow 2 — Model load (server spawn)

```
User: select model + ▶ Start
  Renderer ──[ipc: server:start({ modelPath, ngl, ctxSize, port })]──► Main
    ServerManager.start():
      1. Pre-flight: TCP probe on chosen port (refuse if taken)
      2. spawn('llama-server.exe', ['-m', modelPath, '-ngl', ngl, '--ctx-size', ctx, '--host', '127.0.0.1', '--port', port])
      3. status='starting' → emit to renderer
      4. Poll /health until 200 OK (30s timeout)
      5. status='running' → emit (with port)
      6. (failure) status='error' → emit with last N lines of stderr
    MetricsCollector.attach(pid) → start 1s interval
```

### Flow 3 — Prompt → response (streaming)

```
User: type prompt + Send
  Renderer (direct):
    fetch('http://127.0.0.1:<port>/completion', {
      method: 'POST',
      body: JSON.stringify({ prompt, system_prompt, temperature, ... }),
      signal: abortController.signal,
    })
    Parse SSE (data: {...}\n\n):
      ├─ append token to response area
      ├─ track first-token time + cumulative tokens → live t/s
      └─ stop on 'stop' event or abort
  User [Stop] → abortController.abort() → server-side generation cancelled
```

### Flow 4 — Metrics polling (every 1s)

```
MetricsCollector (main, setInterval 1000ms):
  Promise.all([
    pidusage(serverPid),     // CPU%, RSS
    execNvidiaSmi(),         // VRAM, GPU util (or N/A)
    fetch('/metrics'),       // optional: cumulative prompt/predict t/s
  ])
  → unified snapshot → ipc 'metrics:tick' → renderer
  Renderer: store update → MetricsBar re-render
```

Token-speed shown in the metrics bar is computed from the live SSE stream when one is in flight; otherwise the previous run's average is shown (or `—`).

### Flow 5 — Stop / app quit

```
■ Stop button OR app quit:
  MetricsCollector.detach() → clear interval
  ServerManager.stop():
    1. tree-kill(pid)            // on Windows, this invokes `taskkill /T` to walk the child tree
    2. If still alive after 5s → tree-kill(pid, 'SIGKILL')   // forceful ('taskkill /T /F')
    3. status='stopped' → emit
  On app 'before-quit': run the above synchronously to prevent zombies.
```

## 6. Error Handling

| Case | Detection | UI behaviour |
|---|---|---|
| `llama-server.exe` path unset / wrong | spawn ENOENT | Header → `error`. Auto-open Settings + red banner. |
| `llama-server` exit ≠ 0 (OOM, GPU absent, corrupt model) | child `exit` event | Modal showing last 30 lines of stderr ("Server failed to start"). |
| `/health` not 200 within 30s | poll timeout | "Server didn't become healthy in time. Check logs." + stderr. |
| Port already in use | pre-flight TCP probe | Dialog: "Port {n} is in use. Pick another." No automatic kill. |
| Models directory missing/unreadable | `fs.readdir` error | Inline message in sidebar: "Folder not found. Update in Settings." |
| Models directory empty | zero results | Sidebar message: "No GGUF files found in {path}". |
| `nvidia-smi` missing (not NVIDIA / not in PATH) | ENOENT or first-call failure | Metrics bar: GPU section permanently `N/A`. Logged once; subsequent polls skip GPU probe (no retry). |
| SSE stream interrupted mid-flight | fetch reject | Response area shows "Stream interrupted". Partial output retained. |
| User hits [Stop] | AbortController | Normal termination. Marker "(stopped by user)" in response. |
| Stale llama-server still on port | port-in-use detection at start | Same as port collision — surfaced, not auto-killed. |

### Principles

- "Fixable in Settings" → route user to Settings immediately.
- External process stderr → shown in modal (truncated). This is the single most useful debugging affordance.
- Missing `nvidia-smi` is feature-degradation, not an error.

## 7. Persistence

`electron-store` schema:

```ts
{
  llamaServerPath: string,      // e.g. "C:\\tools\\llama.cpp\\llama-server.exe"
  modelsDir: string,            // e.g. "D:\\models"
  lastUsed: {
    modelPath?: string,
    serverParams: { ngl: number, ctxSize: number, port: number },
    sampling: {
      // basic (always present)
      temp: number,
      topP: number,
      maxTokens: number,
      stop?: string[],
      // advanced (optional — only saved if user expanded the panel and changed)
      topK?: number,
      minP?: number,
      repeatPenalty?: number,
      presencePenalty?: number,
      frequencyPenalty?: number,
      seed?: number,
      mirostat?: 0 | 1 | 2,
    },
    systemPrompt?: string,
  }
}
```

- On quit: persist lastUsed snapshot.
- On boot: restore so `▶ Start` works immediately with the previous configuration.
- Prompt/response content is **not** persisted — Playground is intentionally volatile.

## 8. Project Structure

Scaffold: **`electron-vite`** (React + TS template).

```
llama_test/
├─ package.json
├─ electron.vite.config.ts
├─ tsconfig.json  tsconfig.node.json  tsconfig.web.json
├─ src/
│  ├─ main/
│  │   ├─ index.ts              # app entry, BrowserWindow, IPC wiring
│  │   ├─ server-manager.ts
│  │   ├─ model-scanner.ts
│  │   ├─ metrics-collector.ts
│  │   ├─ settings-store.ts
│  │   └─ ipc.ts                # channel definitions + handlers
│  ├─ preload/
│  │   └─ index.ts              # contextBridge -> window.api
│  ├─ renderer/
│  │   ├─ index.html
│  │   └─ src/
│  │       ├─ main.tsx App.tsx
│  │       ├─ store.ts          # Zustand
│  │       ├─ llama-client.ts   # fetch + SSE parser
│  │       ├─ components/
│  │       │   ├─ ServerControls.tsx
│  │       │   ├─ ModelSidebar.tsx
│  │       │   ├─ Playground.tsx
│  │       │   ├─ MetricsBar.tsx
│  │       │   └─ SettingsModal.tsx
│  │       └─ styles/           # Tailwind
│  └─ shared/
│      └─ types.ts              # IPC payload types (main+renderer)
├─ docs/superpowers/specs/       # this document
└─ tests/
   ├─ main/                      # vitest unit tests
   └─ renderer/                  # vitest + @testing-library/react
```

### Stack confirmed

| Layer | Choice | Notes |
|---|---|---|
| Build | electron-vite | HMR, TS, React out of the box |
| UI | React 18 + TS | required |
| Styles | Tailwind CSS | fast layout, light deps |
| State | Zustand | Redux is overkill |
| Persistence | electron-store | standard |
| Process metrics | pidusage | cross-platform |
| GPU metrics | `nvidia-smi --query-gpu=...` shell-out | no extra deps |
| Child-tree kill | tree-kill | Windows children cleanly via taskkill /T /F |
| Tests | Vitest + @testing-library/react | natural fit with Vite |
| Packaging | electron-builder (NSIS) | reserved for v1.0 |

## 9. Testing

### Unit tests (vitest)

- **`ServerManager`** — mock `child_process.spawn`. Cover state-machine transitions, health-poll timeout, exit-with-non-zero.
- **`ModelScanner`** — temp directory with synthetic `.gguf` files, verify listing + metadata.
- **`MetricsCollector`** — mock `pidusage` and `nvidia-smi` (including ENOENT). Verify parsing + N/A degradation.
- **`llama-client`** (renderer) — SSE parser: chunked frames, partial frames across reads, error mid-stream, AbortController cancellation.
- **`SettingsStore`** — defaults, round-trip read/write, schema migration.

### Component tests (RTL)

- **`MetricsBar`** — snapshot input → display formatting (`6.2GB`, `42.3 t/s`, `N/A`).
- **`Playground`** — Send/Stop button enabled/disabled by server state.
- **`SettingsModal`** — Save disabled when fields empty.

### E2E

Out of scope for v1. Manual smoke checklist instead. Electron + Playwright reserved for v2.

### Out of scope

- 100% coverage targets
- Integration tests for IPC channels (covered transitively by module tests)

## 10. Open Items / Future Work

- Parameter presets (named server + sampling configurations)
- Conversation history (multi-turn, with persistence)
- Multiple llama-server instances side-by-side for A/B comparison
- macOS support (Metal builds; replace `nvidia-smi` with platform-appropriate probe)
- Auto-download / version manager for `llama-server` binary
- Response export (markdown/json save)
- Run history with timing/quality notes (lightweight benchmarking)
