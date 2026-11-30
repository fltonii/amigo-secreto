// Registro de eventos: usado pelo site e pelos scripts (sortear, verificar, postbuild).
// Para um evento novo: crie `src/events/<id>.ts`, importe aqui e acrescente na lista,
// depois rode `pnpm sortear <id>` (gera `src/events/<id>.pairs.generated.ts`).
import desamigoSecreto2026 from './desamigo-secreto-2026.ts'
import familiaTonial2026 from './familia-tonial-2026.ts'
import type { EventDef } from './types.ts'

export type { EventDef }

/** Na ordem em que aparecem na página inicial. */
export const EVENTS: readonly EventDef[] = [familiaTonial2026, desamigoSecreto2026]

export const PAIRS_SUFFIX = '.pairs.generated.ts'

/** O id vai na URL: só letras minúsculas, números e hífen. */
export const EVENT_ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
/** Endereço do painel do dono (`<base>painel/`): não é um evento. */
export const PAINEL_ID = 'painel'

/** Nomes que o build já usa em dist/. */
export const RESERVED_IDS: readonly string[] = ['assets', PAINEL_ID]

export function findEvent(id: string): EventDef | undefined {
  return EVENTS.find((event) => event.id === id)
}
