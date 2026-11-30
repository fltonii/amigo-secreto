import { describe, expect, it } from 'vitest'
import { eventIdFromPath } from './route.ts'

describe('eventIdFromPath', () => {
  const base = '/amigo-secreto/'

  it('returns "" for the event list', () => {
    expect(eventIdFromPath('/amigo-secreto/', base)).toBe('')
    expect(eventIdFromPath('/amigo-secreto', base)).toBe('')
    expect(eventIdFromPath('/amigo-secreto/index.html', base)).toBe('')
  })

  it('reads the event id with or without trailing slash', () => {
    expect(eventIdFromPath('/amigo-secreto/familia-tonial-2026/', base)).toBe('familia-tonial-2026')
    expect(eventIdFromPath('/amigo-secreto/familia-tonial-2026', base)).toBe('familia-tonial-2026')
    expect(eventIdFromPath('/amigo-secreto/familia-tonial-2026/index.html', base)).toBe('familia-tonial-2026')
  })

  it('works with base "/"', () => {
    expect(eventIdFromPath('/', '/')).toBe('')
    expect(eventIdFromPath('/familia-tonial-2026/', '/')).toBe('familia-tonial-2026')
  })
})
