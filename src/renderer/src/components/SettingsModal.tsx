import { useState } from 'react'

type Props = {
  open: boolean
  initial: { llamaServerPath: string; modelsDir: string }
  onSave: (v: { llamaServerPath: string; modelsDir: string }) => Promise<void>
  onCancel: () => void
}

export function SettingsModal({ open, initial, onSave, onCancel }: Props): JSX.Element | null {
  const [serverPath, setServerPath] = useState(initial.llamaServerPath)
  const [modelsDir, setModelsDir] = useState(initial.modelsDir)
  if (!open) return null

  const canSave = serverPath.trim().length > 0 && modelsDir.trim().length > 0

  async function pickServer(): Promise<void> {
    const p = await window.api.dialog.pickFile([{ name: 'llama-server', extensions: ['exe'] }])
    if (p) setServerPath(p)
  }
  async function pickFolder(): Promise<void> {
    const d = await window.api.dialog.pickFolder()
    if (d) setModelsDir(d)
  }

  return (
    <div className="fixed inset-0 z-40 bg-black/60 flex items-center justify-center">
      <div className="w-[520px] bg-neutral-900 border border-neutral-700 rounded-md p-5 space-y-4">
        <h2 className="text-lg font-semibold">Settings</h2>

        <div className="space-y-1">
          <label className="text-sm text-neutral-300">llama-server.exe path</label>
          <div className="flex gap-2">
            <input
              className="flex-1 bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm"
              value={serverPath}
              onChange={(e) => setServerPath(e.target.value)}
              placeholder="C:\tools\llama.cpp\llama-server.exe"
            />
            <button
              type="button"
              className="px-3 py-1 text-sm bg-neutral-700 rounded hover:bg-neutral-600"
              onClick={pickServer}
              aria-label="Browse server"
            >
              Browse…
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-sm text-neutral-300">Models folder</label>
          <div className="flex gap-2">
            <input
              className="flex-1 bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-sm"
              value={modelsDir}
              onChange={(e) => setModelsDir(e.target.value)}
              placeholder="D:\models"
            />
            <button
              type="button"
              className="px-3 py-1 text-sm bg-neutral-700 rounded hover:bg-neutral-600"
              onClick={pickFolder}
              aria-label="Browse folder"
            >
              Browse…
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            className="px-3 py-1 text-sm bg-neutral-800 rounded hover:bg-neutral-700"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            className="px-3 py-1 text-sm bg-blue-600 rounded hover:bg-blue-500 disabled:bg-neutral-700 disabled:opacity-50"
            onClick={() => onSave({ llamaServerPath: serverPath, modelsDir })}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
