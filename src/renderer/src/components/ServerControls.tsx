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
