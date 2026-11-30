/** Id do evento na URL, '' na página inicial, ou null para um caminho inválido. */
export function eventIdFromPath(pathname: string, base: string): string | null {
  if (`${pathname}/` === base) return ''
  if (!pathname.startsWith(base)) return null
  const rest = pathname.slice(base.length)
  if (rest === '' || rest === 'index.html') return ''
  const match = /^([^/]+)(?:\/|\/index\.html)?$/.exec(rest)
  if (!match) return null
  try {
    const id = decodeURIComponent(match[1])
    return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) ? id : null
  } catch {
    return null
  }
}
