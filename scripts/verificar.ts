// Confere o sorteio de TODOS os eventos cadastrados. Não mostra os pares.
import { existsSync, readdirSync } from 'node:fs'
import { EVENT_ID_PATTERN, EVENTS, PAIRS_SUFFIX, RESERVED_IDS } from '../src/events/index.ts'
import { decodePairs, validatePairs } from '../src/lib/draw.ts'

const eventsDir = new URL('../src/events/', import.meta.url)
let failed = false

function report(label: string, problems: string[], ok: string) {
  if (problems.length === 0) {
    console.log(`✓ ${label}: ${ok}`)
  } else {
    failed = true
    console.error(`✗ ${label}:\n  - ${problems.join('\n  - ')}`)
  }
}

if (EVENTS.length === 0) report('eventos', ['Nenhum evento em src/events/index.ts.'], '')

const ids = EVENTS.map((event) => event.id)
const duplicated = ids.filter((id, i) => ids.indexOf(id) !== i)
if (duplicated.length > 0) report('eventos', [`Id repetido: ${[...new Set(duplicated)].join(', ')}`], '')

for (const event of EVENTS) {
  const problems: string[] = []
  const file = new URL(`${event.id}${PAIRS_SUFFIX}`, eventsDir)

  if (!EVENT_ID_PATTERN.test(event.id) || RESERVED_IDS.includes(event.id)) {
    problems.push(`Id inválido: use só letras minúsculas, números e hífen (e não "${RESERVED_IDS.join('", "')}").`)
  } else if (!existsSync(file)) {
    problems.push(`Sorteio ainda não foi feito (falta src/events/${event.id}${PAIRS_SUFFIX}). Rode \`pnpm sortear ${event.id}\`.`)
  } else {
    const { PAIRS_B64 } = (await import(file.href)) as { PAIRS_B64: string }
    problems.push(...validatePairs(event.participants, decodePairs(PAIRS_B64)))
    if (problems.length > 0) {
      problems.push(
        `Se a lista mudou de propósito: pnpm sortear ${event.id} --refazer (isso muda o resultado de todo mundo nesse evento).`,
      )
    }
  }

  report(
    `${event.id} (${event.name})`,
    problems,
    `sorteio válido, ${event.participants.length} pessoas, cada uma dá e recebe exatamente um presente, ninguém tirou a si mesmo.`,
  )
}

for (const name of readdirSync(eventsDir)) {
  if (name.endsWith(PAIRS_SUFFIX) && !ids.includes(name.slice(0, -PAIRS_SUFFIX.length))) {
    report(name, ['Arquivo de sorteio sem evento cadastrado em src/events/index.ts.'], '')
  }
}

if (failed) process.exit(1)
