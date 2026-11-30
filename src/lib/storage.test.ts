import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPerson, loadPerson, savePerson } from './storage.ts'

const family = { id: 'familia-tonial-2026', participants: ['Ana', 'Bia'] }
const other = { id: 'outro-evento', participants: ['Ana', 'Caio'] }

describe('storage', () => {
  let store: Map<string, string>

  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('remembers the person per event', () => {
    savePerson(family.id, 'Bia')
    expect(loadPerson(family)).toBe('Bia')
    expect(loadPerson(other)).toBeNull()
    clearPerson(family.id)
    expect(loadPerson(family)).toBeNull()
  })

  it('ignores names that are not in the event', () => {
    savePerson(other.id, 'Zé')
    expect(loadPerson(other)).toBeNull()
  })

  it('moves the old single key to familia-tonial-2026', () => {
    store.set('amigo-secreto:pessoa', 'Ana')
    expect(loadPerson(other)).toBeNull()
    expect(store.get('amigo-secreto:pessoa')).toBe('Ana')
    expect(loadPerson(family)).toBe('Ana')
    expect(store.has('amigo-secreto:pessoa')).toBe(false)
    expect(store.get('amigo-secreto:familia-tonial-2026:pessoa')).toBe('Ana')
  })

  it('does not overwrite an existing per-event choice with the old key', () => {
    store.set('amigo-secreto:pessoa', 'Ana')
    savePerson(family.id, 'Bia')
    expect(loadPerson(family)).toBe('Bia')
    expect(store.has('amigo-secreto:pessoa')).toBe(false)
    clearPerson(family.id)
    expect(loadPerson(family)).toBeNull()
  })

  it('migrates when the per-event key is empty', () => {
    store.set('amigo-secreto:pessoa', 'Ana')
    store.set('amigo-secreto:familia-tonial-2026:pessoa', '')
    expect(loadPerson(family)).toBe('Ana')
    expect(store.has('amigo-secreto:pessoa')).toBe(false)
  })

  it('overwrites or clears only the selected event', () => {
    savePerson(family.id, 'Ana')
    savePerson(other.id, 'Caio')
    savePerson(family.id, 'Bia')
    expect(loadPerson(family)).toBe('Bia')
    expect(loadPerson(other)).toBe('Caio')
    clearPerson(family.id)
    expect(loadPerson(other)).toBe('Caio')
  })

  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    })
    expect(loadPerson(family)).toBeNull()
    expect(() => savePerson(family.id, 'Ana')).not.toThrow()
    expect(() => clearPerson(family.id)).not.toThrow()
  })
})
