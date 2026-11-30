import { afterEach, describe, expect, it, vi } from 'vitest'
import { agrupar, buscarAberturas, formatarData, SenhaIncorreta, type Abertura } from './painel.ts'

const abertura = (pessoa: string, primeira: string, vezes = 1): Abertura => ({ pessoa, primeira, ultima: primeira, vezes })

describe('agrupar', () => {
  it('splits opened, missing (in participant order) and unknown names', () => {
    const aberturas = [
      abertura('Caio', '2026-12-01T10:00:00.000Z'),
      abertura('Hacker', '2026-12-01T11:00:00.000Z'),
      abertura('Ana', '2026-12-02T10:00:00.000Z', 3),
    ]
    expect(agrupar(['Ana', 'Bia', 'Caio', 'Duda'], aberturas)).toEqual({
      abriram: [aberturas[0], aberturas[2]],
      faltam: ['Bia', 'Duda'],
      desconhecidos: [aberturas[1]],
    })
  })

  it('handles an event nobody opened', () => {
    expect(agrupar(['Ana', 'Bia'], [])).toEqual({ abriram: [], faltam: ['Ana', 'Bia'], desconhecidos: [] })
  })
})

describe('formatarData', () => {
  it('formats as dd/mm HH:mm in São Paulo time', () => {
    expect(formatarData('2026-12-24T23:30:00.000Z')).toBe('24/12 20:30')
    expect(formatarData('2026-01-02T03:04:00.000Z')).toBe('02/01 00:04')
  })

  it('returns the raw value when it is not a date', () => {
    expect(formatarData('ontem')).toBe('ontem')
  })
})

describe('buscarAberturas', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the token and returns the list', async () => {
    const list = [abertura('Ana', '2026-12-01T10:00:00.000Z')]
    const fetch = vi.fn().mockResolvedValue(Response.json({ evento: 'familia-2026', aberturas: [...list, { pessoa: 1 }] }))
    vi.stubGlobal('fetch', fetch)
    expect(await buscarAberturas('https://api.example', 'familia-2026', 'tok')).toEqual(list)
    expect(fetch).toHaveBeenCalledWith('https://api.example/aberturas?evento=familia-2026', {
      headers: { Authorization: 'Bearer tok' },
      cache: 'no-store',
    })
  })

  it('throws SenhaIncorreta on 401 and a plain Error otherwise', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })))
    await expect(buscarAberturas('https://api.example', 'x', 'errado')).rejects.toBeInstanceOf(SenhaIncorreta)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 500 })))
    await expect(buscarAberturas('https://api.example', 'x', 'tok')).rejects.not.toBeInstanceOf(SenhaIncorreta)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ nada: true })))
    await expect(buscarAberturas('https://api.example', 'x', 'tok')).rejects.toThrow('resposta inesperada')
  })
})
