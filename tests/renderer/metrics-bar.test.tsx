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
