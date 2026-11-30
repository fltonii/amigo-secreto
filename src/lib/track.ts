import { API_URL } from '@/config'

/**
 * Avisa o Worker que `person` abriu o resultado em `eventId` (só o nome de quem abriu, nunca quem tirou).
 * Nunca bloqueia nem quebra a tela: qualquer erro é ignorado. Sem API_URL não faz nada.
 */
export function registrarAbertura(eventId: string, person: string, apiUrl: string = API_URL): void {
  if (!apiUrl) return
  try {
    fetch(`${apiUrl}/abriu`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evento: eventId, pessoa: person }),
    }).catch(() => {})
  } catch {
    // ignora
  }
}
