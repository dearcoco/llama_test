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
