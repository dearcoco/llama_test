import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { listModels } from '../../src/main/model-scanner'

let dir: string

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'llama-test-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('ModelScanner.listModels', () => {
  it('returns gguf files with metadata, sorted by name', async () => {
    await writeFile(join(dir, 'b.gguf'), Buffer.alloc(2048))
    await writeFile(join(dir, 'a.GGUF'), Buffer.alloc(1024))
    await writeFile(join(dir, 'readme.txt'), 'no')
    const result = await listModels(dir)
    expect(result.map((m) => m.name)).toEqual(['a', 'b'])
    expect(result[0].sizeBytes).toBe(1024)
    expect(result[1].sizeBytes).toBe(2048)
    expect(result[0].path.endsWith('a.GGUF')).toBe(true)
    expect(result[0].mtimeMs).toBeGreaterThan(0)
  })

  it('returns empty array for a directory with no gguf files', async () => {
    await writeFile(join(dir, 'note.txt'), 'x')
    const result = await listModels(dir)
    expect(result).toEqual([])
  })

  it('throws a tagged error when the directory does not exist', async () => {
    await expect(listModels(join(dir, 'nope'))).rejects.toMatchObject({
      code: 'MODELS_DIR_NOT_FOUND'
    })
  })

  it('does not recurse into subdirectories', async () => {
    const sub = join(dir, 'sub')
    await mkdir(sub)
    await writeFile(join(sub, 'inside.gguf'), Buffer.alloc(10))
    const result = await listModels(dir)
    expect(result).toEqual([])
  })
})
