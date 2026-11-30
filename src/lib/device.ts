// Id aleatório deste aparelho/navegador. O painel usa para saber quem é a dona do celular (a primeira pessoa
// aberta nele) e mostrar quando ela abriu o resultado de outras pessoas. "Não sou X" não apaga este id.

const KEY = 'amigo-secreto:dispositivo'
const VALID = /^[A-Za-z0-9-]{1,64}$/

/** Id estável deste aparelho, ou null se o localStorage ou `crypto.randomUUID` não estiverem disponíveis. */
export function deviceId(): string | null {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && VALID.test(saved)) return saved
    if (typeof crypto?.randomUUID !== 'function') return null
    const id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
    // Se o armazenamento não guardou (alguns modos privados), cada abertura viraria um aparelho novo.
    return localStorage.getItem(KEY) === id ? id : null
  } catch {
    return null
  }
}
