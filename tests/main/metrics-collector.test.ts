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
