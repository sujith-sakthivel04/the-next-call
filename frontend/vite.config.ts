import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = {
  '/api': { target: 'http://127.0.0.1:8011', rewrite: (path: string) => path.replace(/^\/api/, '') },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The recorded live run is read through /api, so the backend needs no change.
  server: { proxy: api },
  preview: { proxy: api },
})
