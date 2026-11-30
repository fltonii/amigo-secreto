import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index.ts'

/** KV em memória com o pedaço da API que o Worker usa (get/put/list com paginação). */
function fakeKV(pageSize = 1000) {
  const store = new Map<string, string>()
  const kv = {
    async get(key: string, type?: string) {
      const value = store.get(key)
      if (value === undefined) return null
      return type === 'json' ? JSON.parse(value) : value
    },
    async put(key: string, value: string) {
      store.set(key, value)
    },
    async list({ prefix = '', cursor }: { prefix?: string; cursor?: string } = {}) {
      const names = [...store.keys()].filter((k) => k.startsWith(prefix)).sort()
      const start = cursor ? Number(cursor) : 0
      const page = names.slice(start, start + pageSize)
      const done = start + pageSize >= names.length
      return { keys: page.map((name) => ({ name })), list_complete: done, cursor: done ? undefined : String(start + pageSize) }
    },
  }
  return { kv: kv as unknown as KVNamespace, store }
}

const TOKEN = 'segredo-de-teste'
const API = 'https://api.example'

let env: Env
let store: Map<string, string>

beforeEach(() => {
  const fake = fakeKV(2)
  env = { ABERTURAS: fake.kv, ADMIN_TOKEN: TOKEN }
  store = fake.store
})

afterEach(() => {
  vi.useRealTimers()
})

const call = (path: string, init?: RequestInit) => worker.fetch(new Request(`${API}${path}`, init), env)

const abrir = (body: unknown, headers: Record<string, string> = {}) =>
  call('/abriu', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

const listar = (evento: string, token: string | null = TOKEN, headers: Record<string, string> = {}) =>
  call(`/aberturas?evento=${encodeURIComponent(evento)}`, {
    headers: token === null ? headers : { Authorization: `Bearer ${token}`, ...headers },
  })

describe('POST /abriu', () => {
  it('creates the record on the first open and increments it afterwards', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T10:00:00.000Z'))
    expect((await abrir({ evento: 'familia-2026', pessoa: 'Ana' })).status).toBe(204)
    expect(JSON.parse(store.get('familia-2026:Ana')!)).toEqual({
      primeira: '2026-12-01T10:00:00.000Z',
      ultima: '2026-12-01T10:00:00.000Z',
      vezes: 1,
    })

    vi.setSystemTime(new Date('2026-12-02T11:30:00.000Z'))
    expect((await abrir({ evento: 'familia-2026', pessoa: 'Ana' })).status).toBe(204)
    expect(JSON.parse(store.get('familia-2026:Ana')!)).toEqual({
      primeira: '2026-12-01T10:00:00.000Z',
      ultima: '2026-12-02T11:30:00.000Z',
      vezes: 2,
    })
  })

  it('accepts accents and spaces in names', async () => {
    expect((await abrir({ evento: 'familia-2026', pessoa: 'Vó Antônia' })).status).toBe(204)
    expect(store.has('familia-2026:Vó Antônia')).toBe(true)
  })

  it.each([
    ['not JSON', '{evento'],
    ['a JSON string', '"oi"'],
    ['null', 'null'],
    ['missing evento', { pessoa: 'Ana' }],
    ['missing pessoa', { evento: 'familia-2026' }],
    ['uppercase evento', { evento: 'Familia-2026', pessoa: 'Ana' }],
    ['evento with slash', { evento: 'familia/2026', pessoa: 'Ana' }],
    ['evento with double hyphen', { evento: 'familia--2026', pessoa: 'Ana' }],
    ['evento longer than 64', { evento: 'a'.repeat(65), pessoa: 'Ana' }],
    ['numeric pessoa', { evento: 'familia-2026', pessoa: 42 }],
    ['empty pessoa', { evento: 'familia-2026', pessoa: '' }],
    ['blank pessoa', { evento: 'familia-2026', pessoa: '   ' }],
    ['pessoa longer than 80', { evento: 'familia-2026', pessoa: 'a'.repeat(81) }],
    ['pessoa with newline', { evento: 'familia-2026', pessoa: 'Ana\nBia' }],
    ['pessoa with NUL', { evento: 'familia-2026', pessoa: 'Ana\u0000' }],
  ])('rejects %s with 400', async (_label, body) => {
    expect((await abrir(body)).status).toBe(400)
    expect(store.size).toBe(0)
  })

  it('accepts the limits exactly', async () => {
    expect((await abrir({ evento: 'a'.repeat(64), pessoa: 'b'.repeat(80) })).status).toBe(204)
  })

  it('rejects bodies over 1 KB with 413 and stores nothing', async () => {
    const big = JSON.stringify({ evento: 'familia-2026', pessoa: 'Ana', lixo: 'x'.repeat(1100) })
    expect((await abrir(big)).status).toBe(413)
    expect(store.size).toBe(0)
  })
})

describe('GET /aberturas', () => {
  it('returns 401 without a token, with a wrong token, or with a non-Bearer header', async () => {
    expect((await listar('familia-2026', null)).status).toBe(401)
    expect((await listar('familia-2026', 'errado')).status).toBe(401)
    expect((await listar('familia-2026', `${TOKEN}x`)).status).toBe(401)
    expect((await listar('familia-2026', null, { Authorization: TOKEN })).status).toBe(401)
  })

  it('returns 401 for everyone when ADMIN_TOKEN is not configured', async () => {
    env.ADMIN_TOKEN = undefined
    expect((await listar('familia-2026', '')).status).toBe(401)
    expect((await listar('familia-2026', 'undefined')).status).toBe(401)
  })

  it('returns 400 for an invalid event id (after checking the token)', async () => {
    expect((await listar('../x')).status).toBe(400)
    expect((await listar('../x', 'errado')).status).toBe(401)
  })

  it('lists only that event, across pages, sorted by first open', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const opens: [string, string, string][] = [
      ['2026-12-03T09:00:00.000Z', 'familia-2026', 'Caio'],
      ['2026-12-01T09:00:00.000Z', 'familia-2026', 'Bia'],
      ['2026-12-02T09:00:00.000Z', 'familia-2026', 'Ana'],
      ['2026-12-04T09:00:00.000Z', 'familia-2026', 'Bia'],
      ['2026-12-01T08:00:00.000Z', 'outro-2026', 'Ana'],
      ['2026-12-05T09:00:00.000Z', 'familia-2026', 'Duda'],
    ]
    for (const [when, evento, pessoa] of opens) {
      vi.setSystemTime(new Date(when))
      expect((await abrir({ evento, pessoa })).status).toBe(204)
    }

    const res = await listar('familia-2026')
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({
      evento: 'familia-2026',
      aberturas: [
        { pessoa: 'Bia', primeira: '2026-12-01T09:00:00.000Z', ultima: '2026-12-04T09:00:00.000Z', vezes: 2 },
        { pessoa: 'Ana', primeira: '2026-12-02T09:00:00.000Z', ultima: '2026-12-02T09:00:00.000Z', vezes: 1 },
        { pessoa: 'Caio', primeira: '2026-12-03T09:00:00.000Z', ultima: '2026-12-03T09:00:00.000Z', vezes: 1 },
        { pessoa: 'Duda', primeira: '2026-12-05T09:00:00.000Z', ultima: '2026-12-05T09:00:00.000Z', vezes: 1 },
      ],
    })
  })

  it('returns an empty list for an event nobody opened', async () => {
    expect(await (await listar('ninguem-2026')).json()).toEqual({ evento: 'ninguem-2026', aberturas: [] })
  })
})

describe('CORS and routing', () => {
  it.each(['https://fltonii.github.io', 'http://localhost:4173', 'http://127.0.0.1:8787', 'http://localhost'])(
    'echoes the allowed origin %s',
    async (origin) => {
      const pre = await call('/abriu', {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
      })
      expect(pre.status).toBe(204)
      expect(pre.headers.get('Access-Control-Allow-Origin')).toBe(origin)
      expect(pre.headers.get('Access-Control-Allow-Headers')).toBe('Content-Type, Authorization')
      expect(pre.headers.get('Access-Control-Allow-Methods')).toContain('POST')

      const preGet = await call('/aberturas', { method: 'OPTIONS', headers: { Origin: origin } })
      expect(preGet.status).toBe(204)
      expect(preGet.headers.get('Access-Control-Allow-Methods')).toContain('GET')

      const post = await abrir({ evento: 'familia-2026', pessoa: 'Ana' }, { Origin: origin })
      expect(post.status).toBe(204)
      expect(post.headers.get('Access-Control-Allow-Origin')).toBe(origin)

      const get = await listar('familia-2026', TOKEN, { Origin: origin })
      expect(get.headers.get('Access-Control-Allow-Origin')).toBe(origin)
      const denied = await listar('familia-2026', 'errado', { Origin: origin })
      expect(denied.status).toBe(401)
      expect(denied.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    },
  )

  it.each([
    'https://evil.example',
    'https://fltonii.github.io.evil.example',
    'http://fltonii.github.io',
    'https://localhost:4173',
    'http://localhost.evil.example',
    'http://localhost:4173.evil.example',
    'null',
  ])('refuses the origin %s without CORS headers', async (origin) => {
    const pre = await call('/abriu', { method: 'OPTIONS', headers: { Origin: origin } })
    expect(pre.status).toBe(403)
    expect(pre.headers.get('Access-Control-Allow-Origin')).toBeNull()

    const post = await abrir({ evento: 'familia-2026', pessoa: 'Ana' }, { Origin: origin })
    expect(post.status).toBe(403)
    expect(post.headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(store.size).toBe(0)
  })

  it('answers without CORS headers when there is no Origin (curl)', async () => {
    const res = await abrir({ evento: 'familia-2026', pessoa: 'Ana' })
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it.each([
    ['GET', '/'],
    ['GET', '/abriu'],
    ['PUT', '/abriu'],
    ['POST', '/aberturas'],
    ['DELETE', '/aberturas'],
    ['GET', '/abriu/x'],
    ['OPTIONS', '/outra'],
  ])('returns 404 for %s %s', async (method, path) => {
    const res = await call(path, { method, headers: { Authorization: `Bearer ${TOKEN}` } })
    expect(res.status).toBe(404)
  })
})
