import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base keeps the build working from any sub-path (Cloudflare Pages,
// a static host, or a Capacitor webview served from file://).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 1500,
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
})
