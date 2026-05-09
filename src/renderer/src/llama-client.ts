export type LlamaCompleteEvent =
  | { kind: 'token'; text: string }
  | { kind: 'done' }

export type LlamaCompleteArgs = {
  port: number
  body: Record<string, unknown>
  signal?: AbortSignal
  fetchFn?: typeof fetch
}

export async function* llamaComplete(args: LlamaCompleteArgs): AsyncGenerator<LlamaCompleteEvent> {
  const fetchFn = args.fetchFn ?? fetch
  const res = await fetchFn(`http://127.0.0.1:${args.port}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...args.body, stream: true }),
    signal: args.signal
  })
  if (!res.ok) {
    throw new Error(`llama-server responded ${res.status}: ${await res.text().catch(() => '')}`)
  }
  if (!res.body) throw new Error('llama-server returned an empty body')

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let idx: number
      while ((idx = buffer.indexOf('\n\n')) !== -1) {
        const frame = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        const evt = parseFrame(frame)
        if (!evt) continue
        if (evt.text) yield { kind: 'token', text: evt.text }
        if (evt.stop) {
          yield { kind: 'done' }
          return
        }
      }
    }
    // Flush trailing frame, if any
    const last = parseFrame(buffer)
    if (last?.text) yield { kind: 'token', text: last.text }
    yield { kind: 'done' }
  } finally {
    reader.releaseLock()
  }
}

// OpenAI-compatible SSE: each frame's payload is either a JSON object whose
// choices[0].delta.content carries a token chunk (and finish_reason marks the
// final frame), or the literal string [DONE] sent after the last data frame.
function parseFrame(frame: string): { text?: string; stop?: boolean } | null {
  const lines = frame.split(/\r?\n/)
  for (const line of lines) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (!payload) continue
    if (payload === '[DONE]') return { stop: true }
    try {
      const obj = JSON.parse(payload) as {
        choices?: Array<{ delta?: { content?: string }; finish_reason?: string | null }>
      }
      const choice = obj.choices?.[0]
      const text = choice?.delta?.content
      const stop = choice?.finish_reason != null && choice.finish_reason !== ''
      return { text, stop }
    } catch {
      return null
    }
  }
  return null
}
