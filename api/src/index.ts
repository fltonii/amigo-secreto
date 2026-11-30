// API mínima para o painel "Quem já abriu".
//   POST /abriu                 { evento, pessoa, dispositivo? }  → 204 (sem senha: os celulares da família chamam)
//   GET  /aberturas?evento=<id> Authorization: Bearer <ADMIN_TOKEN>
//        → { evento, aberturas: [{ pessoa, primeira, ultima, vezes, dispositivos: [ids], porDispositivo }],
//            dispositivos: { [id]: { dona, primeira } } }
// No KV:
//   `<evento>:<pessoa>`              → { primeira, ultima, vezes, dispositivos?: { [id]: { primeira, ultima, vezes } } }
//   `<evento>|dispositivo:<id>`      → { dona, primeira }: a primeira pessoa aberta naquele aparelho (nunca muda).
// O id do evento só tem [a-z0-9-], então `|` separa as duas famílias de chaves sem colisão.

export interface Env {
  ABERTURAS: KVNamespace
  ADMIN_TOKEN?: string
}

export type Contagem = { primeira: string; ultima: string; vezes: number }
export type Abertura = Contagem & { dispositivos?: Record<string, Contagem> }
export type Dispositivo = { dona: string; primeira: string }

const EVENT_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
const MAX_EVENT_ID = 64
const MAX_PERSON = 80
const MAX_BODY_BYTES = 1024
const DEVICE_ID_PATTERN = /^[A-Za-z0-9-]+$/
const MAX_DEVICE_ID = 64
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/

const SITE_ORIGIN = 'https://fltonii.github.io'
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/

export function isAllowedOrigin(origin: string): boolean {
  return origin === SITE_ORIGIN || LOCAL_ORIGIN.test(origin)
}

export function isValidEventId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_EVENT_ID && EVENT_ID_PATTERN.test(value)
}

export function isValidPerson(value: unknown): value is string {
  return (
    typeof value === 'string' && value.trim() !== '' && value.length <= MAX_PERSON && !CONTROL_CHARS.test(value)
  )
}

export function isValidDeviceId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_DEVICE_ID && DEVICE_ID_PATTERN.test(value)
}

const personPrefix = (evento: string) => `${evento}:`
const devicePrefix = (evento: string) => `${evento}|dispositivo:`

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin')
    // Navegadores de outros sites não têm nada a fazer aqui. Sem Origin (curl) segue normal.
    if (origin !== null && !isAllowedOrigin(origin)) return new Response(null, { status: 403, headers: { Vary: 'Origin' } })
    const cors = corsHeaders(origin)

    const { pathname, searchParams } = new URL(request.url)
    const route = pathname === '/abriu' || pathname === '/aberturas' ? pathname : null
    if (!route) return json({ erro: 'não encontrado' }, 404, cors)

    if (request.method === 'OPTIONS') {
      cors.set('Access-Control-Allow-Methods', route === '/abriu' ? 'POST, OPTIONS' : 'GET, OPTIONS')
      cors.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      cors.set('Access-Control-Max-Age', '86400')
      return new Response(null, { status: 204, headers: cors })
    }
    if (route === '/abriu' && request.method === 'POST') return abriu(request, env, cors)
    if (route === '/aberturas' && request.method === 'GET') return aberturas(request, searchParams, env, cors)
    return json({ erro: 'não encontrado' }, 404, cors)
  },
} satisfies ExportedHandler<Env>

async function abriu(request: Request, env: Env, cors: Headers): Promise<Response> {
  const text = await readLimited(request, MAX_BODY_BYTES)
  if (text === null) return json({ erro: 'corpo grande demais' }, 413, cors)

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return json({ erro: 'JSON inválido' }, 400, cors)
  }
  if (typeof body !== 'object' || body === null) return json({ erro: 'JSON inválido' }, 400, cors)
  const { evento, pessoa, dispositivo } = body as Record<string, unknown>
  if (!isValidEventId(evento)) return json({ erro: 'evento inválido' }, 400, cors)
  if (!isValidPerson(pessoa)) return json({ erro: 'pessoa inválida' }, 400, cors)
  if (dispositivo !== undefined && !isValidDeviceId(dispositivo)) return json({ erro: 'dispositivo inválido' }, 400, cors)

  // Ler e gravar não é atômico no KV; duas aberturas no mesmo instante podem contar uma vez só. Tudo bem.
  const now = new Date().toISOString()
  const key = `${personPrefix(evento)}${pessoa}`
  const previous = await env.ABERTURAS.get<Abertura>(key, 'json')
  const next: Abertura = { ...contar(previous, now), ...(previous?.dispositivos && { dispositivos: previous.dispositivos }) }
  if (dispositivo !== undefined) {
    next.dispositivos = { ...next.dispositivos, [dispositivo]: contar(previous?.dispositivos?.[dispositivo], now) }
  }
  await env.ABERTURAS.put(key, JSON.stringify(next))

  // A dona do aparelho é a primeira pessoa aberta nele; depois disso a chave nunca é reescrita.
  if (dispositivo !== undefined) {
    const deviceKey = `${devicePrefix(evento)}${dispositivo}`
    if ((await env.ABERTURAS.get(deviceKey)) === null) {
      const device: Dispositivo = { dona: pessoa, primeira: now }
      await env.ABERTURAS.put(deviceKey, JSON.stringify(device))
    }
  }
  return new Response(null, { status: 204, headers: cors })
}

function contar(previous: Contagem | null | undefined, now: string): Contagem {
  return previous
    ? { primeira: previous.primeira, ultima: now, vezes: (previous.vezes ?? 0) + 1 }
    : { primeira: now, ultima: now, vezes: 1 }
}

async function listKeys(env: Env, prefix: string): Promise<string[]> {
  const keys: string[] = []
  let cursor: string | undefined
  do {
    const page = await env.ABERTURAS.list({ prefix, cursor })
    keys.push(...page.keys.map((k) => k.name))
    cursor = page.list_complete ? undefined : page.cursor
  } while (cursor)
  return keys
}

async function aberturas(request: Request, params: URLSearchParams, env: Env, cors: Headers): Promise<Response> {
  cors.set('Cache-Control', 'no-store')
  if (!(await isAuthorized(request.headers.get('Authorization'), env.ADMIN_TOKEN))) {
    cors.set('WWW-Authenticate', 'Bearer')
    return json({ erro: 'senha incorreta' }, 401, cors)
  }

  const evento = params.get('evento')
  if (!isValidEventId(evento)) return json({ erro: 'evento inválido' }, 400, cors)

  const prefix = personPrefix(evento)
  const devPrefix = devicePrefix(evento)
  const [personKeys, deviceKeys] = await Promise.all([listKeys(env, prefix), listKeys(env, devPrefix)])

  const lista = await Promise.all(
    personKeys.map(async (key) => {
      const value = await env.ABERTURAS.get<Abertura>(key, 'json')
      if (!value) return null
      // Registros da versão anterior não têm `dispositivos`.
      const porDispositivo = value.dispositivos ?? {}
      return {
        pessoa: key.slice(prefix.length),
        primeira: value.primeira,
        ultima: value.ultima,
        vezes: value.vezes,
        dispositivos: Object.keys(porDispositivo),
        porDispositivo,
      }
    }),
  )
  const result = lista
    .filter((item) => item !== null)
    .sort((a, b) => a.primeira.localeCompare(b.primeira) || a.pessoa.localeCompare(b.pessoa))

  const devices = await Promise.all(
    deviceKeys.map(async (key) => [key.slice(devPrefix.length), await env.ABERTURAS.get<Dispositivo>(key, 'json')] as const),
  )
  const dispositivos = Object.fromEntries(devices.filter(([, value]) => value !== null))
  return json({ evento, aberturas: result, dispositivos }, 200, cors)
}

function corsHeaders(origin: string | null): Headers {
  const headers = new Headers({ Vary: 'Origin' })
  if (origin !== null) headers.set('Access-Control-Allow-Origin', origin)
  return headers
}

function json(data: unknown, status: number, headers: Headers): Response {
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(data), { status, headers })
}

/** Lê o corpo como texto, ou null se passar de `limit` bytes (sem ler o resto). */
async function readLimited(request: Request, limit: number): Promise<string | null> {
  const declared = Number(request.headers.get('Content-Length'))
  if (declared > limit) return null
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(bytes)
}

/** Compara em tempo constante: compara os SHA-256 (mesmo tamanho) byte a byte, sem sair cedo. */
export async function isAuthorized(header: string | null, token: string | undefined): Promise<boolean> {
  if (!token || !header?.startsWith('Bearer ')) return false
  const encoder = new TextEncoder()
  const [given, expected] = await Promise.all(
    [header.slice('Bearer '.length), token].map(
      async (value) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))),
    ),
  )
  let diff = 0
  for (let i = 0; i < expected.length; i++) diff |= given[i] ^ expected[i]
  return diff === 0
}
