import { describe, expect, it } from 'vitest'
import { EVENTS } from '../events/index.ts'
import { PAIRS_B64_BY_EVENT } from '../events/pairs.ts'
import { decodePairs, drawPairs, encodePairs, validatePairs } from './draw.ts'

const randomInt = (max: number) => Math.floor(Math.random() * max)

describe('drawPairs', () => {
  it.each(EVENTS.map((event) => [event.id, event] as const))('always produces a valid derangement for %s', (_, event) => {
    for (let run = 0; run < 500; run++) {
      expect(validatePairs(event.participants, drawPairs(event.participants, randomInt))).toEqual([])
    }
  })

  it('rejects duplicate names', () => {
    expect(() => drawPairs(['Ana', 'Ana'], randomInt)).toThrow()
  })
})

describe('validatePairs', () => {
  const people = ['Ana', 'Bia', 'Caio']

  it('accepts a derangement', () => {
    expect(validatePairs(people, { Ana: 'Bia', Bia: 'Caio', Caio: 'Ana' })).toEqual([])
  })

  it('rejects self-pairs', () => {
    expect(validatePairs(people, { Ana: 'Ana', Bia: 'Caio', Caio: 'Bia' })).not.toEqual([])
  })

  it('rejects someone receiving twice or not at all', () => {
    expect(validatePairs(people, { Ana: 'Bia', Bia: 'Ana', Caio: 'Ana' })).not.toEqual([])
  })

  it('rejects missing givers and unknown names', () => {
    expect(validatePairs(people, { Ana: 'Bia', Bia: 'Ana' })).not.toEqual([])
    expect(validatePairs(people, { Ana: 'Bia', Bia: 'Zé', Caio: 'Ana' })).not.toEqual([])
  })
})

describe('encoding', () => {
  it('round-trips accented names', () => {
    const pairs = { 'Vó Rita': 'João Paulo Ortigão', 'João Paulo Ortigão': 'Vó Rita' }
    expect(decodePairs(encodePairs(pairs))).toEqual(pairs)
  })

})

describe('committed events', () => {
  it('every registered event has a draw, and every draw has an event', () => {
    expect(Object.keys(PAIRS_B64_BY_EVENT).sort()).toEqual(EVENTS.map((event) => event.id).sort())
  })

  it.each(EVENTS.map((event) => [event.id, event] as const))('committed draw for %s is valid', (id, event) => {
    expect(validatePairs(event.participants, decodePairs(PAIRS_B64_BY_EVENT[id]))).toEqual([])
  })
})
