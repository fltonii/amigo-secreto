import { API_URL } from '@/config'
import { deviceId } from '@/lib/device'

/**
 * Avisa o Worker que `person` abriu o resultado em `eventId` (só o nome de quem abriu, nunca quem tirou),
 * junto com o id aleatório deste aparelho quando houver.
 * Nunca bloqueia nem quebra a tela: qualquer erro é ignorado. Sem API_URL não faz nada.
 */
export function registrarAbertura(
  eventId: string,
  person: string,
  apiUrl: string = API_URL,
  dispositivo?: string | null,
): void {
  if (!apiUrl) return
  try {
    if (dispositivo === undefined) dispositivo = deviceId()
    fetch(`${apiUrl}/abriu`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ evento: eventId, pessoa: person, ...(dispositivo && { dispositivo }) }),
    }).catch(() => {})
  } catch {
    // ignora
  }
}
