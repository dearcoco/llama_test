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
          : `${gb(snap.vramUsedBytes)}/${gb(snap.vramTotalBytes)} GB`}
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
  const g = n / 1024 ** 3
  if (g >= 1) return `${g.toFixed(1)} GB`
  const mb = n / 1024 ** 2
  return `${mb.toFixed(0)} MB`
}

function gb(n: number): string {
  return (n / 1024 ** 3).toFixed(1)
}
