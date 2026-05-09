import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsModal } from '../../src/renderer/src/components/SettingsModal'

beforeEach(() => {
  // Stub window.api so the component can call it
  ;(window as unknown as { api: unknown }).api = {
    dialog: {
      pickFile: vi.fn().mockResolvedValue('C:\\bin\\llama-server.exe'),
      pickFolder: vi.fn().mockResolvedValue('D:\\models')
    }
  }
})

describe('SettingsModal', () => {
  it('disables Save until both fields are filled', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<SettingsModal open initial={{ llamaServerPath: '', modelsDir: '' }} onSave={onSave} onCancel={() => {}} />)
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: /browse server/i }))
    // After picking the file, modelsDir is still empty → still disabled
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: /browse folder/i }))
    expect(screen.getByRole('button', { name: /save/i })).toBeEnabled()
  })

  it('calls onSave with the chosen paths', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(
      <SettingsModal
        open
        initial={{ llamaServerPath: 'C:\\old.exe', modelsDir: 'D:\\old' }}
        onSave={onSave}
        onCancel={() => {}}
      />
    )
    await userEvent.click(screen.getByRole('button', { name: /save/i }))
    expect(onSave).toHaveBeenCalledWith({
      llamaServerPath: 'C:\\old.exe',
      modelsDir: 'D:\\old'
    })
  })
})
