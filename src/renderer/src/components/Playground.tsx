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
