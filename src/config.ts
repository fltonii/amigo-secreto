/** URL do Worker de `api/`. Vazio desliga o registro de aberturas e o painel (nenhuma chamada de rede). */
export const API_URL: string = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '')
