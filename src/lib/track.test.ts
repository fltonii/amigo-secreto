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

  it('posts only the event and the person, with keepalive, when there is no device id', () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
    registrarAbertura('familia-2026', 'Vó Antônia', 'https://api.example', null)
    expect(fetch).toHaveBeenCalledWith('https://api.example/abriu', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evento: 'familia-2026', pessoa: 'Vó Antônia' }),
    })
  })

  it('includes the device id when there is one', () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
    registrarAbertura('familia-2026', 'Ana', 'https://api.example', 'aparelho-1')
    expect(fetch.mock.calls[0][1].body).toBe(
      JSON.stringify({ evento: 'familia-2026', pessoa: 'Ana', dispositivo: 'aparelho-1' }),
    )
  })

  it('reads the device id from localStorage by default', () => {
    const store = new Map([['amigo-secreto:dispositivo', 'aparelho-salvo']])
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: () => {} })
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetch)
    registrarAbertura('familia-2026', 'Ana', 'https://api.example')
    expect(JSON.parse(fetch.mock.calls[0][1].body).dispositivo).toBe('aparelho-salvo')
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
