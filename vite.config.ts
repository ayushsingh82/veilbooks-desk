import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The public testnet endpoints send no CORS headers, so the browser calls /chain/* on our own origin.
// Dev: this proxy. Production: the rewrite in vercel.json.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/chain': { target: 'https://api-testnet.qore.host', changeOrigin: true, rewrite: (p) => p.replace(/^\/chain/, '') },
    },
  },
})
