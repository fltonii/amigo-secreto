import { afterEach, describe, expect, it, vi } from 'vitest'
import { agrupar, buscarAberturas, formatarData, SenhaIncorreta, type Abertura, type Contagem, type Donas } from './painel.ts'

const PARTICIPANTS = ['Ana', 'Bia', 'Caio', 'Duda']

/** Pessoa aberta só sem id de aparelho (cliente antigo ou armazenamento bloqueado). */
const semId = (pessoa: string, primeira: string, vezes = 1): Abertura => ({
  pessoa,
  primeira,
  ultima: primeira,
  vezes,
  dispositivos: [],
  porDispositivo: {},
})

/** Pessoa aberta em aparelhos: `{ id: [primeira, vezes] }`. */
const comId = (pessoa: string, aparelhos: Record<string, [string, number?]>): Abertura => {
  const porDispositivo: Record<string, Contagem> = {}
  for (const [id, [primeira, vezes = 1]] of Object.entries(aparelhos)) porDispositivo[id] = { primeira, ultima: primeira, vezes }
  const contagens = Object.values(porDispositivo)
  return {
    pessoa,
    primeira: contagens.map((c) => c.primeira).sort()[0],
    ultima: contagens.map((c) => c.ultima).sort().at(-1)!,
    vezes: contagens.reduce((sum, c) => sum + c.vezes, 0),
    dispositivos: Object.keys(porDispositivo),
    porDispositivo,
  }
}

const donas = (map: Record<string, string>): Donas =>
  Object.fromEntries(Object.entries(map).map(([id, dona]) => [id, { dona, primeira: '2026-12-01T00:00:00.000Z' }]))

const D1 = '2026-12-01T10:00:00.000Z'
const D2 = '2026-12-01T10:05:00.000Z'
const D3 = '2026-12-01T10:10:00.000Z'
const D4 = '2026-12-02T09:00:00.000Z'

describe('agrupar', () => {
  it('counts an open without a device as the person opening their own result', () => {
    expect(agrupar(PARTICIPANTS, { aberturas: [semId('Caio', D1, 2)], dispositivos: {} })).toEqual({
      abriram: [{ pessoa: 'Caio', primeira: D1, vezes: 2 }],
      faltam: [
        { pessoa: 'Ana', vistoPor: [] },
        { pessoa: 'Bia', vistoPor: [] },
        { pessoa: 'Duda', vistoPor: [] },
      ],
      olharam: [],
      desconhecidos: [],
    })
  })

  it('counts the owner opening twice on their own device', () => {
    const grupos = agrupar(PARTICIPANTS, { aberturas: [comId('Ana', { a1: [D1, 2] })], dispositivos: donas({ a1: 'Ana' }) })
    expect(grupos.abriram).toEqual([{ pessoa: 'Ana', primeira: D1, vezes: 2 }])
    expect(grupos.olharam).toEqual([])
  })

  it('shows the owner peeking at two others, who still count as not opened', () => {
    const grupos = agrupar(PARTICIPANTS, {
      aberturas: [comId('Ana', { a1: [D1] }), comId('Caio', { a1: [D2] }), comId('Bia', { a1: [D3] })],
      dispositivos: donas({ a1: 'Ana' }),
    })
    expect(grupos.abriram).toEqual([{ pessoa: 'Ana', primeira: D1, vezes: 1 }])
    expect(grupos.faltam).toEqual([
      { pessoa: 'Bia', vistoPor: ['Ana'] },
      { pessoa: 'Caio', vistoPor: ['Ana'] },
      { pessoa: 'Duda', vistoPor: [] },
    ])
    expect(grupos.olharam).toEqual([
      {
        dona: 'Ana',
        abriu: [
          { pessoa: 'Caio', quando: D2 },
          { pessoa: 'Bia', quando: D3 },
        ],
      },
    ])
  })

  it('lists every owner who peeked at the same person, in participant order', () => {
    const grupos = agrupar(PARTICIPANTS, {
      aberturas: [comId('Caio', { c1: [D1] }), comId('Ana', { a1: [D1] }), comId('Duda', { c1: [D2], a1: [D3] })],
      dispositivos: donas({ a1: 'Ana', c1: 'Caio' }),
    })
    expect(grupos.abriram.map((a) => a.pessoa)).toEqual(['Ana', 'Caio'])
    expect(grupos.faltam).toEqual([
      { pessoa: 'Bia', vistoPor: [] },
      { pessoa: 'Duda', vistoPor: ['Ana', 'Caio'] },
    ])
    expect(grupos.olharam).toEqual([
      { dona: 'Ana', abriu: [{ pessoa: 'Duda', quando: D3 }] },
      { dona: 'Caio', abriu: [{ pessoa: 'Duda', quando: D2 }] },
    ])
  })

  it('puts someone who owns one device and was peeked on another in "abriram" and still shows the peek', () => {
    const grupos = agrupar(PARTICIPANTS, {
      aberturas: [comId('Ana', { a1: [D1] }), comId('Bia', { a1: [D2], b1: [D4, 3] })],
      dispositivos: donas({ a1: 'Ana', b1: 'Bia' }),
    })
    // Só as aberturas no celular dela contam: primeira vez e vezes não incluem a olhada da Ana.
    expect(grupos.abriram).toEqual([
      { pessoa: 'Ana', primeira: D1, vezes: 1 },
      { pessoa: 'Bia', primeira: D4, vezes: 3 },
    ])
    expect(grupos.faltam.map((f) => f.pessoa)).toEqual(['Caio', 'Duda'])
    expect(grupos.olharam).toEqual([{ dona: 'Ana', abriu: [{ pessoa: 'Bia', quando: D2 }] }])
  })

  it('keeps opens without a device id (old clients) mixed with device opens', () => {
    // Registro antigo da Bia (2 vezes sem id) e depois a Ana olhou no celular dela.
    const bia: Abertura = {
      pessoa: 'Bia',
      primeira: D1,
      ultima: D3,
      vezes: 3,
      dispositivos: ['a1'],
      porDispositivo: { a1: { primeira: D3, ultima: D3, vezes: 1 } },
    }
    const grupos = agrupar(PARTICIPANTS, { aberturas: [bia, comId('Ana', { a1: [D2] })], dispositivos: donas({ a1: 'Ana' }) })
    expect(grupos.abriram).toEqual([
      { pessoa: 'Bia', primeira: D1, vezes: 2 },
      { pessoa: 'Ana', primeira: D2, vezes: 1 },
    ])
    expect(grupos.olharam).toEqual([{ dona: 'Ana', abriu: [{ pessoa: 'Bia', quando: D3 }] }])
  })

  it('treats a device with no known owner as the person\'s own', () => {
    const grupos = agrupar(PARTICIPANTS, { aberturas: [comId('Duda', { x: [D1] })], dispositivos: {} })
    expect(grupos.abriram).toEqual([{ pessoa: 'Duda', primeira: D1, vezes: 1 }])
  })

  it('keeps unknown names apart and out of the peeks', () => {
    const hacker = comId('Hacker', { a1: [D2] })
    const grupos = agrupar(PARTICIPANTS, {
      aberturas: [comId('Ana', { a1: [D1] }), hacker, semId('Zé', D3)],
      dispositivos: donas({ a1: 'Ana' }),
    })
    expect(grupos.abriram.map((a) => a.pessoa)).toEqual(['Ana'])
    expect(grupos.desconhecidos).toEqual([hacker, semId('Zé', D3)])
    expect(grupos.olharam).toEqual([])
    expect(grupos.faltam.every((f) => f.vistoPor.length === 0)).toBe(true)
  })

  it('handles an event nobody opened', () => {
    expect(agrupar(['Ana', 'Bia'], { aberturas: [], dispositivos: {} })).toEqual({
      abriram: [],
      faltam: [
        { pessoa: 'Ana', vistoPor: [] },
        { pessoa: 'Bia', vistoPor: [] },
      ],
      olharam: [],
      desconhecidos: [],
    })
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

  it('sends the token and returns the list and the device owners', async () => {
    const list = [comId('Ana', { a1: [D1] })]
    const dispositivos = donas({ a1: 'Ana' })
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        evento: 'familia-2026',
        aberturas: [...list, { pessoa: 1 }],
        dispositivos: { ...dispositivos, ruim: { dona: 2 } },
      }),
    )
    vi.stubGlobal('fetch', fetch)
    expect(await buscarAberturas('https://api.example', 'familia-2026', 'tok')).toEqual({ aberturas: list, dispositivos })
    expect(fetch).toHaveBeenCalledWith('https://api.example/aberturas?evento=familia-2026', {
      headers: { Authorization: 'Bearer tok' },
      cache: 'no-store',
    })
  })

  it('accepts the previous response shape (no devices)', async () => {
    const old = { pessoa: 'Ana', primeira: D1, ultima: D1, vezes: 2 }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ evento: 'x', aberturas: [old] })))
    expect(await buscarAberturas('https://api.example', 'x', 'tok')).toEqual({
      aberturas: [semId('Ana', D1, 2)],
      dispositivos: {},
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
