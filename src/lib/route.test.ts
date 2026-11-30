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

  it('uses only the pathname, so query strings and hashes do not affect routing', () => {
    const url = new URL('https://example.com/amigo-secreto/familia-tonial-2026/?nome=Ana#lista')
    expect(eventIdFromPath(url.pathname, base)).toBe('familia-tonial-2026')
  })

  it('decodes an encoded id and leaves reserved ids for the event lookup', () => {
    expect(eventIdFromPath('/amigo-secreto/%66amilia-tonial-2026/', base)).toBe('familia-tonial-2026')
    expect(eventIdFromPath('/amigo-secreto/assets/', base)).toBe('assets')
  })

  it('reads the painel like any other id (the app routes it to the dashboard)', () => {
    expect(eventIdFromPath('/amigo-secreto/painel/', base)).toBe('painel')
    expect(eventIdFromPath('/amigo-secreto/painel', base)).toBe('painel')
    expect(eventIdFromPath('/amigo-secreto/painel/index.html', base)).toBe('painel')
    expect(eventIdFromPath('/amigo-secreto/painel/extra', base)).toBeNull()
  })

  it.each([
    '/',
    '/index.html',
    '/amigo-secreto-extra/',
    '/amigo-secreto//',
    '/amigo-secreto/index.html/',
    '/amigo-secreto/index.html/index.html',
    '/amigo-secreto/index.html/familia-tonial-2026',
    '/amigo-secreto/familia-tonial-2026/extra',
    '/amigo-secreto/familia-tonial-2026//',
    '/amigo-secreto/FAMILIA-TONIAL-2026/',
    '/amigo-secreto/familia-tonial-2026%2Fextra/',
    '/amigo-secreto/%/',
  ])('rejects malformed or unrelated paths: %s', (pathname) => {
    expect(eventIdFromPath(pathname, base)).toBeNull()
  })
})
