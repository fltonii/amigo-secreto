import { useEffect, useRef, useState } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EVENTS, findEvent, PAINEL_ID, type EventDef } from '@/events'
import { pairsFor } from '@/events/pairs'
import type { Pairs } from '@/lib/draw'
import { eventIdFromPath } from '@/lib/route'
import { clearPerson, loadPerson, savePerson } from '@/lib/storage'
import { registrarAbertura } from '@/lib/track'
import PainelPage from '@/PainelPage'

const BASE = import.meta.env.BASE_URL
const SITE_NAME = 'Amigo Secreto'

// Sem roteador: cada evento tem a própria página em `<base><id>/` (o build gera uma cópia do index.html para cada um).
export default function App() {
  const eventId = eventIdFromPath(window.location.pathname, BASE)
  const isPainel = eventId === PAINEL_ID
  const event = eventId && !isPainel ? findEvent(eventId) : undefined
  const pairs = event ? pairsFor(event.id) : null

  const title =
    eventId === ''
      ? SITE_NAME
      : isPainel
        ? `Painel · ${SITE_NAME}`
        : event
          ? `${SITE_NAME}: ${event.name}`
          : `Evento não encontrado · ${SITE_NAME}`
  useEffect(() => {
    document.title = title
  }, [title])

  if (eventId === '') return <EventList />
  if (isPainel) return <PainelPage />
  if (!event) return <NotFound message="Não encontramos esse evento. Confira o link ou escolha na lista." />
  if (!pairs) return <NotFound message="O sorteio deste evento ainda não foi feito." />
  return <EventPage event={event} pairs={pairs} />
}

const pageClass = 'mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 py-8'

function EventList() {
  return (
    <main className={pageClass}>
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">{SITE_NAME} 🎁</h1>
      <p className="text-lg leading-relaxed">Escolha o seu evento:</p>
      <ul className="flex flex-col gap-3">
        {EVENTS.map((event) => (
          <li key={event.id}>
            <Button
              asChild
              variant="outline"
              size="xl"
              className="min-h-16 justify-start border-2 bg-card text-left font-medium shadow-sm hover:border-primary/40 hover:bg-accent"
            >
              <a href={`${BASE}${event.id}/`}>{event.name}</a>
            </Button>
          </li>
        ))}
      </ul>
    </main>
  )
}

function NotFound({ message }: { message: string }) {
  return (
    <main className={pageClass}>
      <h1 className="text-[1.75rem] leading-tight font-bold text-primary">Evento não encontrado 😕</h1>
      <p className="text-lg leading-relaxed">{message}</p>
      <Button asChild size="xl">
        <a href={BASE}>Ver todos os eventos</a>
      </Button>
    </main>
  )
}

// choose → confirm → reveal; "welcome" é a tela inicial de quem já se identificou antes.
type Screen =
  | { name: 'welcome'; person: string }
  | { name: 'choose' }
  | { name: 'confirm'; person: string }
  | { name: 'reveal'; person: string }

function EventPage({ event, pairs }: { event: EventDef; pairs: Pairs }) {
  const [screen, setScreen] = useState<Screen>(() => {
    const person = loadPerson(event)
    return person ? { name: 'welcome', person } : { name: 'choose' }
  })
  const [remembered, setRemembered] = useState(() => loadPerson(event))
  const mainRef = useRef<HTMLElement>(null)
  const pickedButtonRef = useRef<HTMLButtonElement>(null)

  // Cada tela nova começa do topo (exceto ao abrir/fechar a confirmação por cima da lista).
  const listVisible = screen.name === 'choose' || screen.name === 'confirm'
  const view = listVisible ? 'list' : screen.name
  useEffect(() => {
    window.scrollTo(0, 0)
    mainRef.current?.querySelector('h1')?.focus({ preventScroll: true })
  }, [view])

  const goHome = () => setScreen(remembered ? { name: 'welcome', person: remembered } : { name: 'choose' })

  const confirm = (person: string) => {
    savePerson(event.id, person)
    setRemembered(person)
    setScreen({ name: 'reveal', person })
  }

  const forget = () => {
    clearPerson(event.id)
    setRemembered(null)
    setScreen({ name: 'choose' })
  }

  return (
    <main ref={mainRef} className={pageClass}>
      {(screen.name === 'welcome' || (listVisible && !remembered)) && (
        <a
          href={BASE}
          className="-my-2 inline-flex min-h-14 items-center self-start text-lg text-muted-foreground underline underline-offset-4 hover:text-primary focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          ← Todos os eventos
        </a>
      )}

      {screen.name === 'welcome' && (
        <WelcomeScreen
          event={event}
          person={screen.person}
          onReveal={() => setScreen({ name: 'reveal', person: screen.person })}
          onChooseOther={() => setScreen({ name: 'choose' })}
          onForget={forget}
        />
      )}

      {listVisible && (
        <ChooseScreen
          event={event}
          onPick={(person, button) => {
            pickedButtonRef.current = button
            setScreen({ name: 'confirm', person })
          }}
          onBack={remembered ? goHome : undefined}
        />
      )}

      {screen.name === 'reveal' && (
        <RevealScreen
          key={screen.person}
          event={event}
          person={screen.person}
          drawn={pairs[screen.person]}
          onDone={goHome}
        />
      )}

      <ConfirmDialog
        person={screen.name === 'confirm' ? screen.person : null}
        onConfirm={confirm}
        onCancel={() => setScreen((s) => (s.name === 'confirm' ? { name: 'choose' } : s))}
        onCloseFocus={() => {
          const button = pickedButtonRef.current
          if (button?.isConnected) button.focus({ preventScroll: true })
          else mainRef.current?.querySelector('h1')?.focus({ preventScroll: true })
        }}
      />
    </main>
  )
}

function Title({ event }: { event: EventDef }) {
  return (
    <h1 tabIndex={-1} className="flex flex-col gap-1 outline-none">
      <span className="text-lg font-semibold text-muted-foreground">{SITE_NAME} 🎁</span>
      <span className="text-[1.75rem] leading-tight font-bold text-primary">{event.name}</span>
    </h1>
  )
}

function PriceCard({ event }: { event: EventDef }) {
  return (
    <Card className="flex-row items-center gap-3 border-secondary-foreground/20 bg-secondary px-5 py-4 text-secondary-foreground shadow-none">
      <span aria-hidden className="text-2xl">
        🎄
      </span>
      <p className="text-lg">
        Valor do presente: <strong className="font-semibold">{event.priceLimit}</strong>
      </p>
    </Card>
  )
}

function ChooseScreen({
  event,
  onPick,
  onBack,
}: {
  event: EventDef
  onPick: (person: string, button: HTMLButtonElement) => void
  onBack?: () => void
}) {
  return (
    <>
      <header className="flex flex-col gap-4">
        {onBack && (
          <Button variant="link" className="h-auto min-h-14 self-start p-0 text-lg" onClick={onBack}>
            ← Voltar
          </Button>
        )}
        <Title event={event} />
        <p className="text-lg leading-relaxed">
          Toque no seu nome na lista abaixo para descobrir quem você tirou. Cada pessoa só deve ver o próprio amigo
          secreto.
        </p>
        <PriceCard event={event} />
      </header>

      <section aria-labelledby="lista-nomes" className="flex flex-col gap-3">
        <h2 id="lista-nomes" className="text-xl font-semibold">
          Qual é o seu nome?
        </h2>
        <ul className="flex flex-col gap-3">
          {event.participants.map((person) => (
            <li key={person}>
              <Button
                variant="outline"
                size="xl"
                className="min-h-16 justify-start border-2 bg-card text-left font-medium shadow-sm hover:border-primary/40 hover:bg-accent"
                onClick={(e) => onPick(person, e.currentTarget)}
              >
                {person}
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function ConfirmDialog({
  person,
  onConfirm,
  onCancel,
  onCloseFocus,
}: {
  person: string | null
  onConfirm: (person: string) => void
  onCancel: () => void
  onCloseFocus: () => void
}) {
  // Mantém o último nome durante a animação de fechamento.
  const [shown, setShown] = useState(person)
  if (person && person !== shown) setShown(person)

  return (
    <AlertDialog open={person !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent
        className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] gap-6 overflow-y-auto rounded-2xl p-6 sm:max-w-md"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onCloseFocus()
        }}
      >
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="text-[1.75rem] leading-tight font-bold">
            Você é <span className="text-primary">{shown}</span>?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-lg leading-relaxed text-foreground">
            Se você confirmar, vai ver quem <strong>{shown}</strong> tirou. Só confirme se esse for o seu nome.
            Confira se ninguém está olhando a sua tela.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-3 sm:flex-col">
          <AlertDialogAction size="xl" onClick={() => shown && onConfirm(shown)}>
            Sim, sou eu
          </AlertDialogAction>
          <AlertDialogCancel size="xl" className="border-2">
            Não, voltar
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function WelcomeScreen({
  event,
  person,
  onReveal,
  onChooseOther,
  onForget,
}: {
  event: EventDef
  person: string
  onReveal: () => void
  onChooseOther: () => void
  onForget: () => void
}) {
  return (
    <>
      <Title event={event} />
      <section className="flex flex-col gap-4">
        <h2 className="text-[1.75rem] leading-tight font-semibold">Olá, {person}! 👋</h2>
        <p className="text-lg leading-relaxed">Toque no botão abaixo para ver de novo quem você tirou.</p>
      </section>
      <div className="flex flex-col gap-3">
        <Button size="xl" onClick={onReveal}>
          Ver meu amigo secreto
        </Button>
        <Button variant="outline" size="xl" className="border-2 bg-card" onClick={onChooseOther}>
          Ver o amigo secreto de outra pessoa
        </Button>
      </div>
      <PriceCard event={event} />
      <Button
        variant="link"
        className="h-auto min-h-14 max-w-full self-center whitespace-normal p-2 text-lg text-muted-foreground underline"
        onClick={onForget}
      >
        Não sou {person}
      </Button>
    </>
  )
}

function RevealScreen({
  event,
  person,
  drawn,
  onDone,
}: {
  event: EventDef
  person: string
  drawn: string
  onDone: () => void
}) {
  // Registra uma vez por tela de resultado (o ref evita o segundo disparo do StrictMode em dev).
  const tracked = useRef<string | null>(null)
  useEffect(() => {
    const key = `${event.id}:${person}`
    if (tracked.current === key) return
    tracked.current = key
    registrarAbertura(event.id, person)
  }, [event.id, person])

  return (
    <>
      <Title event={event} />
      <p className="text-xl leading-relaxed">
        <strong>{person}</strong>, o seu amigo secreto é:
      </p>

      <Card
        role="status"
        className="items-center border-2 border-primary/30 px-6 py-10 text-center shadow-md motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in motion-safe:zoom-in-95"
      >
        <span aria-hidden className="text-5xl">
          🎁
        </span>
        <p className="text-[2.25rem] leading-tight font-bold break-words text-primary">{drawn}</p>
      </Card>

      <p className="text-center text-xl font-semibold">Não conte para ninguém! 🤫</p>
      <PriceCard event={event} />
      <Button size="xl" onClick={onDone}>
        Entendi
      </Button>
    </>
  )
}
