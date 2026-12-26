import { defineConfig } from '@playwright/test'

const url = process.env.RABBITRY_URL || 'http://127.0.0.1:5197'
export default defineConfig({
  testDir: './e2e',
  use: { baseURL: url },
  webServer: process.env.RABBITRY_URL
    ? undefined
    : {
        command:
          'node scripts/ensure-template.mjs && pnpm --filter @rabbitry/web exec vite --mode e2e --host 127.0.0.1 --port 5197 --strictPort',
        url,
      },
})
