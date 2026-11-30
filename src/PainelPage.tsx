import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { API_URL } from '@/config'
import { EVENTS, type EventDef } from '@/events'
import {
  agrupar,
  buscarAberturas,
  clearToken,
  formatarData,
  loadToken,
  saveToken,
  SenhaIncorreta,
  type Aberta,
  type DadosEvento,
} from '@/lib/painel'

const pageClass = 'mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 py-8'

// Página do dono (não tem link nas páginas públicas): quem já abriu o resultado em cada evento.
export default function PainelPage() {
  return (
    <main className={pageClass}>
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">Painel 🎁</h1>
      {API_URL ? (
        <Painel apiUrl={API_URL} />
      ) : (
        <p className="text-lg leading-relaxed">
          O painel não está configurado: falta definir <code>VITE_API_URL</code> no build.
        </p>
      )}
    </main>
  )
}

type Estado =
  | { name: 'carregando' }
  | { name: 'pronto'; dados: Record<string, DadosEvento>; quando: Date }
  | { name: 'erro'; mensagem: string }

type Resultado = Estado | 'senha-incorreta'

/** Busca as aberturas de todos os eventos. */
async function buscarTudo(apiUrl: string, token: string): Promise<Resultado> {
  try {
    const listas = await Promise.all(EVENTS.map((event) => buscarAberturas(apiUrl, event.id, token)))
    return { name: 'pronto', dados: Object.fromEntries(EVENTS.map((e, i) => [e.id, listas[i]])), quando: new Date() }
  } catch (error) {
    if (error instanceof SenhaIncorreta) return 'senha-incorreta'
    return { name: 'erro', mensagem: 'Não foi possível carregar. Confira a internet e toque em Atualizar.' }
  }
}

function Painel({ apiUrl }: { apiUrl: string }) {
  const [token, setToken] = useState(loadToken)
  const [loginError, setLoginError] = useState<string | null>(null)
  const [estado, setEstado] = useState<Estado>({ name: 'carregando' })

  // Só a resposta do último pedido vale (Atualizar duas vezes, ou Sair com um pedido no caminho).
  const ultimoPedido = useRef(0)

  const buscar = (tokenAtual: string) => {
    const pedido = ++ultimoPedido.current
    void buscarTudo(apiUrl, tokenAtual).then((resultado) => {
      if (pedido !== ultimoPedido.current) return
      if (resultado === 'senha-incorreta') {
        clearToken()
        setToken(null)
        setLoginError('Senha incorreta.')
      } else {
        if (resultado.name === 'pronto') saveToken(tokenAtual)
        setEstado(resultado)
      }
    })
  }

  // Com a senha já salva, busca os dados ao abrir a página.
  const buscarAoAbrir = useRef(buscar)
  useEffect(() => {
    const salvo = loadToken()
    if (salvo) buscarAoAbrir.current(salvo)
  }, [])

  const atualizar = (tokenAtual: string) => {
    setEstado({ name: 'carregando' })
    buscar(tokenAtual)
  }

  if (!token) {
    return (
      <Login
        error={loginError}
        onSubmit={(value) => {
          setLoginError(null)
          setToken(value)
          atualizar(value)
        }}
      />
    )
  }

  const sair = () => {
    ultimoPedido.current++
    clearToken()
    setToken(null)
    setLoginError(null)
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" className="min-h-14 flex-1 rounded-xl text-lg" onClick={() => atualizar(token)}>
          Atualizar
        </Button>
        <Button variant="link" className="h-auto min-h-14 p-2 text-lg text-muted-foreground underline" onClick={sair}>
          Sair
        </Button>
      </div>

      {estado.name === 'carregando' && (
        <p role="status" className="text-lg">
          Carregando…
        </p>
      )}
      {estado.name === 'erro' && (
        <p role="alert" className="text-lg text-destructive">
          {estado.mensagem}
        </p>
      )}
      {estado.name === 'pronto' && (
        <>
          <p className="text-base text-muted-foreground">Atualizado às {formatarHora(estado.quando)}.</p>
          {EVENTS.map((event) => (
            <EventoCard key={event.id} event={event} dados={estado.dados[event.id] ?? SEM_DADOS} />
          ))}
        </>
      )}
    </>
  )
}

function Login({ error, onSubmit }: { error: string | null; onSubmit: (token: string) => void }) {
  const [value, setValue] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value) onSubmit(value)
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label htmlFor="senha-painel" className="text-xl font-semibold">
        Senha do painel
      </label>
      <input
        id="senha-painel"
        type="password"
        autoComplete="current-password"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'senha-erro' : undefined}
        className="min-h-14 w-full rounded-xl border-2 border-input bg-card px-4 text-xl shadow-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive"
      />
      {error && (
        <p id="senha-erro" role="alert" className="text-lg font-semibold text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="xl">
        Entrar
      </Button>
    </form>
  )
}

const SEM_DADOS: DadosEvento = { aberturas: [], dispositivos: {} }

function EventoCard({ event, dados }: { event: EventDef; dados: DadosEvento }) {
  const { abriram, faltam, olharam, desconhecidos } = agrupar(event.participants, dados)
  const total = event.participants.length
  return (
    <Card className="gap-5 border-2 px-5 py-5">
      <h2 className="text-xl leading-tight font-bold text-primary">
        {event.name}
      </h2>

      <section className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">
          Já abriram ({abriram.length}/{total})
        </h3>
        {abriram.length === 0 ? (
          <p className="text-base text-muted-foreground">Ninguém ainda.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {abriram.map((a) => (
              <AberturaItem key={a.pessoa} abertura={a} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">Ainda não abriram ({faltam.length})</h3>
        {faltam.length === 0 ? (
          <p className="text-base text-muted-foreground">Todo mundo já abriu. 🎉</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {faltam.map(({ pessoa, vistoPor }) => (
              <li key={pessoa} className="text-lg break-words">
                {pessoa}
                {vistoPor.length > 0 && (
                  <span className="text-base text-muted-foreground"> · visto no celular de {vistoPor.join(', ')}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {olharam.length > 0 && (
        <section className="flex flex-col gap-2 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
          <h3 className="text-lg font-semibold">Olharam o resultado de outras pessoas 👀</h3>
          <ul className="flex flex-col gap-2">
            {olharam.map(({ dona, abriu }) => (
              <li key={dona} className="text-lg break-words">
                <span className="font-medium">{dona}</span> também abriu:{' '}
                {abriu.map((o) => `${o.pessoa} (${formatarData(o.quando)})`).join(', ')}
              </li>
            ))}
          </ul>
        </section>
      )}

      {desconhecidos.length > 0 && (
        <section className="flex flex-col gap-2 border-t pt-4">
          <h3 className="text-base font-semibold text-muted-foreground">Nomes desconhecidos ({desconhecidos.length})</h3>
          <ul className="flex flex-col gap-1 text-base text-muted-foreground">
            {desconhecidos.map((a) => (
              <AberturaItem key={a.pessoa} abertura={a} small />
            ))}
          </ul>
        </section>
      )}
    </Card>
  )
}

function AberturaItem({ abertura, small = false }: { abertura: Aberta; small?: boolean }) {
  return (
    <li className={small ? 'text-base break-words' : 'flex flex-col text-lg'}>
      <span className={small ? '' : 'font-medium'}>{abertura.pessoa}</span>{' '}
      <span className="text-base text-muted-foreground">
        primeira vez: {formatarData(abertura.primeira)}
        {abertura.vezes > 1 && ` (${abertura.vezes} vezes)`}
      </span>
    </li>
  )
}

const timeFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
const formatarHora = (date: Date) => timeFormat.format(date)
