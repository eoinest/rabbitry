import { copyFileSync, globSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { microfrontends } from '@vercel/microfrontends/experimental/vite'
import { nitro } from 'nitro/vite'

export default defineConfig(({ mode, command }) => {
  const envDir = fileURLToPath(new URL('../../', import.meta.url))
  let tailnet: string | undefined
  if (command === 'serve' && mode === 'development') {
    const env = loadEnv(mode, envDir, [
      'APP_ORIGIN',
      'DEV_TAILNET_ORIGIN',
      'DATABASE_URL',
      'GOOGLE_CLIENT_',
      'TURNSTILE_',
      'R2_',
    ])
    Object.assign(process.env, env)
    tailnet = env.DEV_TAILNET_ORIGIN
  }
  const testServer = command === 'serve' && mode === 'e2e'
  const admin = process.env.RABBITRY_DEPLOYMENT === 'admin'
  return {
    define: { __ADMIN_BUILD__: JSON.stringify(admin || testServer) },
    envDir,
    // Leave Sharp intact so Nitro traces the platform-specific native libraries.
    ssr: { external: ['sharp'] },
    server: {
      ...(tailnet && { host: '127.0.0.1', allowedHosts: [new URL(tailnet).hostname] }),
      proxy: {
        '^/docs(?:[/?]|$)': {
          target: testServer ? 'http://127.0.0.1:5198' : 'http://127.0.0.1:3001',
          ws: true,
        },
      },
    },
    resolve: {
      alias: testServer
        ? { '@rabbitry/server/runtime': join(envDir, 'apps/server/test/runtime.ts') }
        : undefined,
    },
    plugins: [
      command === 'build' && !admin && microfrontends(),
      tailwindcss(),
      mode !== 'test' && tanstackStart(),
      command === 'build' &&
        nitro({
          traceDeps: ['sharp'],
          output: process.env.VERCEL
            ? { dir: join(envDir, '.vercel/output') }
            : admin
              ? { dir: join(envDir, 'apps/web/.output-admin') }
              : {},
          hooks: {
            compiled({ options }) {
              // Prisma locates the generated native engine alongside the bundled server.
              const engines = globSync(
                join(
                  envDir,
                  'node_modules/.pnpm/@prisma+client*/node_modules/.prisma/client/*query_engine*.node',
                ),
              )
              if (!engines.length) throw new Error('Run pnpm db:generate before building.')
              for (const engine of engines)
                copyFileSync(engine, join(options.output.serverDir, basename(engine)))
            },
          },
        }),
      react(),
    ],
  }
})
