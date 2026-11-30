import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  base: '/amigo-secreto/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  // api/ tem os próprios testes e dependências (`pnpm test` dentro de api/).
  test: {
    exclude: [...configDefaults.exclude, 'api/**'],
  },
})
