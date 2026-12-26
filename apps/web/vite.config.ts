import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode, command }) => {
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const tailnet =
    command === 'serve' && loadEnv(mode, root, 'DEV_TAILNET_ORIGIN').DEV_TAILNET_ORIGIN
  return {
    plugins: [react(), tailwindcss()],
    server: {
      ...(tailnet && { host: '127.0.0.1', allowedHosts: [new URL(tailnet).hostname] }),
      proxy: { '/api': { target: 'http://127.0.0.1:4100', changeOrigin: false } },
    },
  }
})
