import type { EventDef } from '@/events/types'

const keyFor = (eventId: string) => `amigo-secreto:${eventId}:pessoa`

// Antes de existirem vários eventos, a pessoa lembrada ficava numa chave única.
const LEGACY_KEY = 'amigo-secreto:pessoa'
const LEGACY_EVENT_ID = 'familia-tonial-2026'

// localStorage pode falhar (modo privado, armazenamento bloqueado); nesse caso só não lembramos.
export function loadPerson(event: Pick<EventDef, 'id' | 'participants'>): string | null {
  try {
    const key = keyFor(event.id)
    if (event.id === LEGACY_EVENT_ID && localStorage.getItem(key) === null) {
      const legacy = localStorage.getItem(LEGACY_KEY)
      if (legacy !== null) {
        localStorage.setItem(key, legacy)
        localStorage.removeItem(LEGACY_KEY)
      }
    }
    const name = localStorage.getItem(key)
    return name && event.participants.includes(name) ? name : null
  } catch {
    return null
  }
}

export function savePerson(eventId: string, name: string) {
  try {
    localStorage.setItem(keyFor(eventId), name)
  } catch {
    // ignora
  }
}

export function clearPerson(eventId: string) {
  try {
    localStorage.removeItem(keyFor(eventId))
  } catch {
    // ignora
  }
}
