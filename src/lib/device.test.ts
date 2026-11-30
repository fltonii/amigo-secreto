import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deviceId } from './device.ts'
import { clearPerson, savePerson } from './storage.ts'

describe('deviceId', () => {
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

  it('creates a random id once and returns the same id afterwards', () => {
    const id = deviceId()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(store.get('amigo-secreto:dispositivo')).toBe(id)
    expect(deviceId()).toBe(id)
  })

  it('is not cleared when the person is forgotten', () => {
    const id = deviceId()
    savePerson('familia-2026', 'Ana')
    clearPerson('familia-2026')
    expect(deviceId()).toBe(id)
  })

  it('replaces a stored value that is not a valid id', () => {
    store.set('amigo-secreto:dispositivo', 'não vale')
    const id = deviceId()
    expect(id).not.toBe('não vale')
    expect(id).toMatch(/^[A-Za-z0-9-]+$/)
  })

  it('returns null when storage throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(deviceId()).toBeNull()
  })

  it('returns null when storage silently drops writes', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
    expect(deviceId()).toBeNull()
  })

  it('returns null when crypto.randomUUID is unavailable', () => {
    vi.stubGlobal('crypto', {})
    expect(deviceId()).toBeNull()
    expect(store.size).toBe(0)
  })
})
