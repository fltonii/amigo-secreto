import { expect, it } from 'vitest'
import { pairsFor } from './pairs.ts'

it.each(['evento-sem-sorteio', 'constructor', '__proto__'])('returns null for an event without a draw: %s', (id) => {
  expect(pairsFor(id)).toBeNull()
})
