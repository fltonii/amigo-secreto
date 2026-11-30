// Faz o sorteio de UM evento e grava src/events/<id>.pairs.generated.ts.
// Uso: pnpm sortear <id-do-evento> [--refazer]
// ATENÇÃO: refazer o sorteio muda o resultado de todo mundo naquele evento.
import { randomInt } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { EVENTS, findEvent, PAIRS_SUFFIX } from '../src/events/index.ts'
import { drawPairs, encodePairs, validatePairs } from '../src/lib/draw.ts'

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

const args = process.argv.slice(2)
const redo = args.includes('--refazer')
const unknownFlags = args.filter((arg) => arg.startsWith('-') && arg !== '--refazer')
const ids = args.filter((arg) => !arg.startsWith('-'))
const known = EVENTS.map((event) => `  ${event.id}  (${event.name})`).join('\n')

if (unknownFlags.length > 0) fail(`Opção desconhecida: ${unknownFlags.join(' ')}`)
if (ids.length !== 1) fail(`Uso: pnpm sortear <id-do-evento> [--refazer]\n\nEventos cadastrados:\n${known}`)

const id = ids[0]
const event = findEvent(id) ?? fail(`Evento "${id}" não está em src/events/index.ts.\n\nEventos cadastrados:\n${known}`)

const relativePath = `src/events/${id}${PAIRS_SUFFIX}`
const output = new URL(`../${relativePath}`, import.meta.url)
if (existsSync(output) && !redo) {
  fail(
    `O sorteio de "${event.name}" já existe (${relativePath}). Nada foi alterado.\n` +
      `Refazer muda o resultado de TODO MUNDO nesse evento, inclusive de quem já viu o próprio amigo secreto.\n` +
      `Se é isso mesmo que você quer: pnpm sortear ${id} --refazer`,
  )
}

const pairs = drawPairs(event.participants, (max) => randomInt(max))

const problems = validatePairs(event.participants, pairs)
if (problems.length > 0) fail('Sorteio inválido (não foi salvo):\n- ' + problems.join('\n- '))

writeFileSync(
  output,
  `// Gerado por \`pnpm sortear\`. Não edite à mão.\n` +
    `// Contém o sorteio em base64 (JSON { quem dá: quem recebe }).\n` +
    `export const PAIRS_B64 =\n  '${encodePairs(pairs)}'\n`,
  // Sem --refazer, nunca sobrescreve um arquivo que já existe.
  { flag: redo ? 'w' : 'wx' },
)

console.log(`Sorteio de "${event.name}" feito para ${event.participants.length} pessoas e salvo em ${relativePath}.`)
console.log(`Rode \`pnpm verificar\`, depois faça commit e push para publicar.`)
console.log(`(Para desfazer antes do commit: git checkout ${relativePath}, ou apague o arquivo se ele é novo.)`)
