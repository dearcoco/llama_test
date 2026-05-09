import { describe, it, expect, vi } from 'vitest'
import { llamaComplete } from '../../src/renderer/src/llama-client'

function makeStreamResponse(chunks: string[]): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c))
      controller.close()
    }
  })
  return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}

describe('llamaComplete', () => {
  it('yields tokens parsed from SSE data frames', async () => {
    const chunks = [
      'data: {"content":"Hel"}\n\n',
      'data: {"content":"lo"}\n\n',
      'data: {"content":" world","stop":true}\n\n'
    ]
    const fetchFn = vi.fn().mockResolvedValue(makeStreamResponse(chunks))

    const out: string[] = []
    let done = false
    for await (const evt of llamaComplete({
      port: 8080,
      body: { prompt: 'hi' },
      fetchFn
    })) {
      if (evt.kind === 'token') out.push(evt.text)
      if (evt.kind === 'done') done = true
    }
    expect(out.join('')).toBe('Hello world')
    expect(done).toBe(true)
  })

  it('handles a frame that spans read boundaries', async () => {
    const chunks = [
      'data: {"content":"par',
      'tial"}\n\ndata: {"content":"!","stop":true}\n\n'
    ]
    const fetchFn = vi.fn().mockResolvedValue(makeStreamResponse(chunks))

    const out: string[] = []
    for await (const evt of llamaComplete({ port: 8080, body: { prompt: 'x' }, fetchFn })) {
      if (evt.kind === 'token') out.push(evt.text)
    }
    expect(out.join('')).toBe('partial!')
  })

  it('aborts the stream when the AbortSignal fires', async () => {
    const ctrl = new AbortController()
    const fetchFn = vi.fn().mockImplementation((_url, init) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          // never close — caller will abort
          init?.signal?.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError')))
        }
      })
      return Promise.resolve(new Response(stream, { status: 200 }))
    })

    const iter = llamaComplete({ port: 8080, body: { prompt: 'x' }, fetchFn, signal: ctrl.signal })
    queueMicrotask(() => ctrl.abort())
    const events: string[] = []
    try {
      for await (const evt of iter) events.push(evt.kind)
    } catch (err) {
      expect((err as Error).name).toBe('AbortError')
    }
  })

  it('surfaces a non-2xx response as a thrown error', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('boom', { status: 500 }))
    const iter = llamaComplete({ port: 8080, body: { prompt: 'x' }, fetchFn })
    await expect(async () => {
      for await (const _ of iter) void _
    }).rejects.toThrow(/500/)
  })
})
