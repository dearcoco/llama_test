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
