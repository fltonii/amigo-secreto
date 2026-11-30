// Junta cada evento com o seu sorteio. Só para o site (usa import.meta.glob do Vite).
import { decodePairs, type Pairs } from '@/lib/draw'
import { PAIRS_SUFFIX } from './index.ts'

const files = import.meta.glob<string>('./*.pairs.generated.ts', { eager: true, import: 'PAIRS_B64' })

/** { id do evento: sorteio em base64 } */
export const PAIRS_B64_BY_EVENT: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, b64]) => [path.slice('./'.length, -PAIRS_SUFFIX.length), b64]),
)

/** null se o sorteio desse evento ainda não foi feito. */
export function pairsFor(eventId: string): Pairs | null {
  if (!Object.hasOwn(PAIRS_B64_BY_EVENT, eventId)) return null
  const b64 = PAIRS_B64_BY_EVENT[eventId]
  return b64 ? decodePairs(b64) : null
}
