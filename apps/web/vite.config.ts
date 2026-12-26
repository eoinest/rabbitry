import { copyFileSync, globSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'

export default defineConfig(({ mode, command }) => {
  const envDir = fileURLToPath(new URL('../../', import.meta.url))
  if (command === 'serve' && mode === 'development') {
    const env = loadEnv(mode, envDir, ['APP_ORIGIN', 'DATABASE_URL', 'GOOGLE_CLIENT_'])
    Object.assign(process.env, env)
  }
  const devRuntimes: Record<string, string> = {
    e2e: 'apps/server/test/runtime.ts',
    seeded: 'apps/web/dev/runtime.ts',
  }
  const devRuntime = command === 'serve' && devRuntimes[mode]
  return {
    envDir,
    resolve: {
      alias: devRuntime ? { '@rabbitry/server/runtime': join(envDir, devRuntime) } : undefined,
    },
    plugins: [
      tailwindcss(),
      mode !== 'test' && tanstackStart(),
      command === 'build' &&
        nitro({
          output: process.env.VERCEL ? { dir: join(envDir, '.vercel/output') } : {},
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
