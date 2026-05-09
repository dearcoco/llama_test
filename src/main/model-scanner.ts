import { readdir, stat } from 'node:fs/promises'
import { join, basename, extname } from 'node:path'
import type { ModelInfo } from '@shared/types'

export class ModelsDirError extends Error {
  code: 'MODELS_DIR_NOT_FOUND' | 'MODELS_DIR_UNREADABLE'
  constructor(code: ModelsDirError['code'], message: string) {
    super(message)
    this.code = code
  }
}

export async function listModels(dir: string): Promise<ModelInfo[]> {
  let entries: string[]
  try {
    entries = await readdir(dir)
  } catch (err) {
    const e = err as NodeJS.ErrnoException
    if (e.code === 'ENOENT') {
      throw new ModelsDirError('MODELS_DIR_NOT_FOUND', `Folder not found: ${dir}`)
    }
    throw new ModelsDirError('MODELS_DIR_UNREADABLE', `Cannot read folder: ${dir}`)
  }

  const ggufs = entries.filter((name) => extname(name).toLowerCase() === '.gguf')
  const results: ModelInfo[] = []
  for (const name of ggufs) {
    const full = join(dir, name)
    let st
    try {
      st = await stat(full)
    } catch {
      continue
    }
    if (!st.isFile()) continue
    results.push({
      path: full,
      name: basename(name, extname(name)),
      sizeBytes: st.size,
      mtimeMs: st.mtimeMs
    })
  }
  results.sort((a, b) => a.name.localeCompare(b.name))
  return results
}
