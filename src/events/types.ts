/** Um amigo secreto. O sorteio fica em `src/events/<id>.pairs.generated.ts` (gerado por `pnpm sortear <id>`). */
export type EventDef = {
  /** Vai na URL: só letras minúsculas, números e hífen. Ex.: `familia-tonial-2026`. */
  id: string
  /** Nome mostrado no título. */
  name: string
  /** A ordem aqui é a ordem em que os nomes aparecem na tela. */
  participants: readonly string[]
  /** Texto do valor do presente. */
  priceLimit: string
}
