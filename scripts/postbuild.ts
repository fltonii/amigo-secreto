// Depois do `vite build`: cria dist/<id>/index.html para cada evento (o GitHub Pages serve
// arquivos estáticos, então cada evento precisa da sua página), dist/painel/index.html (painel do dono)
// e dist/404.html como reserva.
// O app lê o id do evento da URL, então todas são cópias do mesmo index.html.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { EVENT_ID_PATTERN, EVENTS, PAINEL_ID, RESERVED_IDS } from '../src/events/index.ts'

const BASE = '/amigo-secreto/' // igual ao `base` do vite.config.ts
const dist = new URL('../dist/', import.meta.url)
const html = readFileSync(new URL('index.html', dist), 'utf8')

// As cópias ficam em outras pastas, então todo src/href precisa ser absoluto.
const relative = [...html.matchAll(/\b(?:src|href)="([^"]*)"/g)]
  .map((match) => match[1])
  .filter((url) => !url.startsWith(BASE) && !url.startsWith('data:') && !/^https?:/.test(url))
if (relative.length > 0) {
  console.error(`postbuild: URLs fora de ${BASE} em dist/index.html: ${relative.join(', ')}`)
  process.exit(1)
}

for (const { id } of EVENTS) {
  if (!EVENT_ID_PATTERN.test(id) || RESERVED_IDS.includes(id)) {
    console.error(`postbuild: id de evento inválido: "${id}"`)
    process.exit(1)
  }
  mkdirSync(new URL(`${id}/`, dist), { recursive: true })
  writeFileSync(new URL(`${id}/index.html`, dist), html)
}
mkdirSync(new URL(`${PAINEL_ID}/`, dist), { recursive: true })
writeFileSync(new URL(`${PAINEL_ID}/index.html`, dist), html)
writeFileSync(new URL('404.html', dist), html)

console.log(`postbuild: ${EVENTS.length} página(s) de evento + ${PAINEL_ID}/ + 404.html em dist/.`)
