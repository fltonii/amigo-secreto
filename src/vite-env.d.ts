/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL do Worker de `api/` (sem barra no fim). Vazio: sem registro de aberturas e sem painel. */
  readonly VITE_API_URL?: string
}
