// Painel do dono: quem já abriu o resultado em cada evento (dados do Worker de `api/`).

export type Abertura = { pessoa: string; primeira: string; ultima: string; vezes: number }

export class SenhaIncorreta extends Error {}

const TOKEN_KEY = 'amigo-secreto:painel:token'

export function loadToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) || null
  } catch {
    return null
  }
}

export function saveToken(token: string) {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // ignora: fica só nesta aba
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    // ignora
  }
}

/** Aberturas de um evento. Lança SenhaIncorreta no 401 e Error em qualquer outra falha. */
export async function buscarAberturas(apiUrl: string, eventId: string, token: string): Promise<Abertura[]> {
  const res = await fetch(`${apiUrl}/aberturas?evento=${encodeURIComponent(eventId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (res.status === 401) throw new SenhaIncorreta()
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data: unknown = await res.json()
  const list = (data as { aberturas?: unknown } | null)?.aberturas
  if (!Array.isArray(list)) throw new Error('resposta inesperada')
  return list.filter(
    (item): item is Abertura =>
      typeof item?.pessoa === 'string' &&
      typeof item.primeira === 'string' &&
      typeof item.ultima === 'string' &&
      typeof item.vezes === 'number',
  )
}

export type Grupos = {
  /** Na ordem em que vieram (a API ordena pela primeira abertura). */
  abriram: Abertura[]
  /** Na ordem da lista de participantes. */
  faltam: string[]
  /** Nomes que chegaram na API mas não estão no evento (POSTs errados ou de brincadeira). */
  desconhecidos: Abertura[]
}

export function agrupar(participants: readonly string[], aberturas: readonly Abertura[]): Grupos {
  const known = new Set(participants)
  const opened = new Set(aberturas.map((a) => a.pessoa))
  return {
    abriram: aberturas.filter((a) => known.has(a.pessoa)),
    faltam: participants.filter((p) => !opened.has(p)),
    desconhecidos: aberturas.filter((a) => !known.has(a.pessoa)),
  }
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** "dd/mm HH:mm" no horário de Brasília. */
export function formatarData(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : dateFormat.format(date).replace(',', '')
}
