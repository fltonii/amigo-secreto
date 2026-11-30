/** Id do evento na URL (`<base><id>/`), ou '' na página inicial. */
export function eventIdFromPath(pathname: string, base: string): string {
  if (`${pathname}/` === base) return ''
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : pathname
  return rest.split('/').find((segment) => segment && segment !== 'index.html') ?? ''
}
