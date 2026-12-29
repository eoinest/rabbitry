import { execFileSync } from 'node:child_process'

// The public project owns migrations for the shared database.
if (process.env.VERCEL_ENV === 'production' && process.env.RABBITRY_DEPLOYMENT !== 'admin') {
  const connection = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  if (!URL.canParse(connection)) throw new Error('Production requires a valid database URL.')

  // Prisma's migration lock needs a direct connection. Keep the runtime URL pooled.
  const url = new URL(connection)
  if (url.hostname.endsWith('.neon.tech')) {
    url.hostname = url.hostname.replace(/^([^.]+)-pooler\./, '$1.')
  }

  execFileSync('pnpm', ['db:migrate'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url.href },
  })
}
