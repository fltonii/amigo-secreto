import { afterEach, describe, expect, it, vi } from 'vitest'
import { registrarAbertura } from './track.ts'

describe('registrarAbertura', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('does nothing without an API URL', () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    registrarAbertura('familia-2026', 'Ana', '')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('posts only the event and the person, with keepalive', () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
    registrarAbertura('familia-2026', 'Vó Antônia', 'https://api.example')
    expect(fetch).toHaveBeenCalledWith('https://api.example/abriu', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evento: 'familia-2026', pessoa: 'Vó Antônia' }),
    })
  })

  it('swallows network errors and synchronous throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    expect(() => registrarAbertura('familia-2026', 'Ana', 'https://api.example')).not.toThrow()
    vi.stubGlobal('fetch', () => {
      throw new TypeError('blocked')
    })
    expect(() => registrarAbertura('familia-2026', 'Ana', 'https://api.example')).not.toThrow()
    await new Promise((resolve) => setTimeout(resolve, 0)) // nenhuma rejeição solta
  })
})
