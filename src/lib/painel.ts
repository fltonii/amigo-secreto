// Painel do dono: quem já abriu o resultado em cada evento (dados do Worker de `api/`).

export type Contagem = { primeira: string; ultima: string; vezes: number }

/** Uma pessoa aberta no evento, como vem do Worker. */
export type Abertura = Contagem & {
  pessoa: string
  /** Ids dos aparelhos em que essa pessoa foi aberta (vazio em aberturas sem id ou da versão anterior). */
  dispositivos: string[]
  porDispositivo: Record<string, Contagem>
}

/** Dona de cada aparelho: a primeira pessoa aberta nele. */
export type Donas = Record<string, { dona: string; primeira: string }>

export type DadosEvento = { aberturas: Abertura[]; dispositivos: Donas }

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

/** Aberturas e donas de aparelho de um evento. Lança SenhaIncorreta no 401 e Error em qualquer outra falha. */
export async function buscarAberturas(apiUrl: string, eventId: string, token: string): Promise<DadosEvento> {
  const res = await fetch(`${apiUrl}/aberturas?evento=${encodeURIComponent(eventId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (res.status === 401) throw new SenhaIncorreta()
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = (await res.json()) as { aberturas?: unknown; dispositivos?: unknown } | null
  const list = data?.aberturas
  if (!Array.isArray(list)) throw new Error('resposta inesperada')
  const aberturas = list.filter(isContagem).map(lerAbertura).filter((a) => a !== null)
  return { aberturas, dispositivos: lerDonas(data?.dispositivos) }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

function isContagem(value: unknown): value is Contagem & Record<string, unknown> {
  return (
    isObject(value) &&
    typeof value.primeira === 'string' &&
    typeof value.ultima === 'string' &&
    typeof value.vezes === 'number'
  )
}

function lerAbertura(item: Contagem & Record<string, unknown>): Abertura | null {
  if (typeof item.pessoa !== 'string') return null
  const porDispositivo: Record<string, Contagem> = {}
  if (isObject(item.porDispositivo)) {
    for (const [id, value] of Object.entries(item.porDispositivo)) {
      if (isContagem(value)) porDispositivo[id] = { primeira: value.primeira, ultima: value.ultima, vezes: value.vezes }
    }
  }
  const dispositivos = Array.isArray(item.dispositivos)
    ? item.dispositivos.filter((id): id is string => typeof id === 'string')
    : []
  return { pessoa: item.pessoa, primeira: item.primeira, ultima: item.ultima, vezes: item.vezes, dispositivos, porDispositivo }
}

function lerDonas(value: unknown): Donas {
  const donas: Donas = {}
  if (!isObject(value)) return donas
  for (const [id, item] of Object.entries(value)) {
    if (isObject(item) && typeof item.dona === 'string' && typeof item.primeira === 'string') {
      donas[id] = { dona: item.dona, primeira: item.primeira }
    }
  }
  return donas
}

/** Uma linha de "Já abriram": só as aberturas que contam como da própria pessoa. */
export type Aberta = { pessoa: string; primeira: string; vezes: number }
export type Falta = { pessoa: string; /** Donas dos celulares em que o resultado dessa pessoa foi visto. */ vistoPor: string[] }
export type Olhada = { dona: string; abriu: { pessoa: string; quando: string }[] }

export type Grupos = {
  /** Pela primeira abertura própria. */
  abriram: Aberta[]
  /** Na ordem da lista de participantes. */
  faltam: Falta[]
  /** Quem abriu o resultado de outras pessoas no próprio celular (donas na ordem dos participantes). */
  olharam: Olhada[]
  /** Nomes que chegaram na API mas não estão no evento (POSTs errados ou de brincadeira). */
  desconhecidos: Abertura[]
}

/**
 * Regra: a primeira pessoa aberta num aparelho é a dona dele. Abrir outra pessoa no mesmo aparelho é "olhar"
 * o resultado dela: aparece como a dona tendo olhado e não conta como a pessoa ter aberto o próprio.
 * Aberturas sem id de aparelho (navegador antigo, armazenamento bloqueado) contam como da própria pessoa.
 */
export function agrupar(participants: readonly string[], { aberturas, dispositivos }: DadosEvento): Grupos {
  const known = new Set(participants)
  const ordem = (nome: string) => (known.has(nome) ? participants.indexOf(nome) : participants.length)
  const porOrdem = (a: string, b: string) => ordem(a) - ordem(b) || a.localeCompare(b)

  const abriram: Aberta[] = []
  const vistoPor = new Map<string, Set<string>>()
  // dona → pessoa → primeira vez que olhou
  const olhadas = new Map<string, Map<string, string>>()

  for (const a of aberturas) {
    if (!known.has(a.pessoa)) continue
    const contagem = (id: string) => a.porDispositivo[id]
    const proprios = a.dispositivos.filter((id) => (dispositivos[id]?.dona ?? a.pessoa) === a.pessoa)
    const alheios = a.dispositivos.filter((id) => !proprios.includes(id))
    const vezesComId = a.dispositivos.reduce((sum, id) => sum + (contagem(id)?.vezes ?? 0), 0)
    const vezesSemId = Math.max(0, a.vezes - vezesComId)

    if (vezesSemId > 0 || proprios.length > 0) {
      // Sem saber quando foi a abertura sem id, usa a primeira geral (é a dela quando veio antes das com id).
      const datas = proprios.map((id) => contagem(id)?.primeira ?? a.primeira)
      if (vezesSemId > 0) datas.push(a.primeira)
      const vezes = vezesSemId + proprios.reduce((sum, id) => sum + (contagem(id)?.vezes ?? 0), 0)
      abriram.push({ pessoa: a.pessoa, primeira: datas.sort()[0], vezes: Math.max(1, vezes) })
    }

    for (const id of alheios) {
      const dona = dispositivos[id].dona
      const quando = contagem(id)?.primeira ?? a.primeira
      if (!vistoPor.has(a.pessoa)) vistoPor.set(a.pessoa, new Set())
      vistoPor.get(a.pessoa)!.add(dona)
      if (!olhadas.has(dona)) olhadas.set(dona, new Map())
      const daDona = olhadas.get(dona)!
      const antes = daDona.get(a.pessoa)
      if (!antes || quando < antes) daDona.set(a.pessoa, quando)
    }
  }

  const abertas = new Set(abriram.map((a) => a.pessoa))
  return {
    abriram: abriram.sort((x, y) => x.primeira.localeCompare(y.primeira) || porOrdem(x.pessoa, y.pessoa)),
    faltam: participants
      .filter((p) => !abertas.has(p))
      .map((pessoa) => ({ pessoa, vistoPor: [...(vistoPor.get(pessoa) ?? [])].sort(porOrdem) })),
    olharam: [...olhadas.keys()].sort(porOrdem).map((dona) => ({
      dona,
      abriu: [...olhadas.get(dona)!]
        .map(([pessoa, quando]) => ({ pessoa, quando }))
        .sort((x, y) => x.quando.localeCompare(y.quando) || porOrdem(x.pessoa, y.pessoa)),
    })),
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
