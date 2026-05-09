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
