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
  const [lastStderr, setLastStderr] = useState<string | null>(null)
  const [stderrModalOpen, setStderrModalOpen] = useState(false)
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
      if (s.serverStatus.stderrTail) {
        setLastStderr(s.serverStatus.stderrTail)
        setStderrModalOpen(true)
      } else {
        setLastStderr('(no output captured from llama-server)')
        setStderrModalOpen(true)
      }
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
      const messages: Array<{ role: 'system' | 'user'; content: string }> = []
      if (s.systemPrompt.trim()) messages.push({ role: 'system', content: s.systemPrompt })
      messages.push({ role: 'user', content: s.prompt })

      for await (const evt of llamaComplete({
        port,
        signal: abortRef.current.signal,
        body: {
          messages,
          temperature: s.sampling.temp,
          top_p: s.sampling.topP,
          max_tokens: s.sampling.maxTokens,
          // llama-server accepts these as extras even on the chat endpoint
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
    setStderrModalOpen(false)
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
          {lastStderr && (
            <button
              type="button"
              className="text-xs underline"
              onClick={() => setStderrModalOpen(true)}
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

      {stderrModalOpen && lastStderr && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center">
          <div className="w-[680px] bg-neutral-900 border border-neutral-700 rounded p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm">Server log (stderr tail)</h2>
              <button type="button" className="text-xs px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700" onClick={() => setStderrModalOpen(false)}>
                Close
              </button>
            </div>
            <pre className="text-xs whitespace-pre-wrap max-h-[60vh] overflow-y-auto bg-neutral-950 p-2 rounded">
              {lastStderr}
            </pre>
          </div>
        </div>
      )}
    </div>
  )
}

