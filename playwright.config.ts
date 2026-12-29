import { defineConfig } from '@playwright/test'

const url = process.env.RABBITRY_URL || 'http://127.0.0.1:5197'
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: url },
  webServer: process.env.RABBITRY_URL
    ? undefined
    : [
        {
          command:
            'pnpm docs:build && pnpm --filter @rabbitry/docs exec next start --port 5198 --hostname 127.0.0.1',
          url: 'http://127.0.0.1:5198/docs',
        },
        {
          command:
            'node scripts/ensure-template.mjs && pnpm --filter @rabbitry/web exec vite --mode e2e --host 127.0.0.1 --port 5197 --strictPort',
          url,
        },
      ],
})
