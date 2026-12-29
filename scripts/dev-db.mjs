import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'
import { parseEnv } from 'node:util'

const root = join(homedir(), '.local', 'share', 'rabbitry')
const data = join(root, 'postgres')
const envFile = new URL('../.env', import.meta.url)
const database = 'rabbitry_dev'
const url = new URL('postgresql://localhost/' + database)
url.username = userInfo().username
url.searchParams.set('host', root)
const action = process.argv[2]
if (!['setup', 'start', 'stop'].includes(action)) throw new Error('Expected setup, start, or stop.')
const file = existsSync(envFile) ? readFileSync(envFile, 'utf8') : ''
const env = { ...parseEnv(file), ...process.env }
if (action !== 'stop') {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new Error(
      'Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the root .env. See apps/server/setup.md.',
    )
  }
  // Only manage the private cluster. A supplied URL may point at production.
  if (env.DATABASE_URL && env.DATABASE_URL !== url.href) {
    console.log('Using the configured database. Skipping local PostgreSQL.')
    process.exit(0)
  }
  if (process.env.DATABASE_URL === '') throw new Error('Unset the empty DATABASE_URL override.')
  if (action === 'start' && !env.DATABASE_URL) {
    throw new Error('Missing DATABASE_URL. Run pnpm dev:setup first.')
  }
}

const bin =
  process.env.PG_BINDIR || spawnSync('pg_config', ['--bindir'], { encoding: 'utf8' }).stdout?.trim()
if (!bin || !existsSync(join(bin, 'pg_ctl'))) {
  throw new Error(
    'Install PostgreSQL 17 and set PG_BINDIR to its bin directory. See apps/server/setup.md.',
  )
}
const run = (name, args) => execFileSync(join(bin, name), args, { stdio: 'inherit' })
const running = () =>
  spawnSync(join(bin, 'pg_ctl'), ['-D', data, 'status'], { stdio: 'ignore' }).status === 0
if (action === 'stop') {
  if (running()) run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop'])
  process.exit(0)
}

if (!existsSync(join(data, 'PG_VERSION'))) {
  if (action === 'start') throw new Error('Missing local database. Run pnpm dev:setup first.')
  mkdirSync(root, { recursive: true, mode: 0o700 })
  run('initdb', [
    '-D',
    data,
    '--no-locale',
    '-E',
    'UTF8',
    '--auth-local=peer',
    '--auth-host=reject',
    '-c',
    'listen_addresses=',
    '-c',
    'unix_socket_directories=' + root,
    '-c',
    'unix_socket_permissions=0700',
  ])
}
if (!running()) run('pg_ctl', ['-D', data, '-l', join(root, 'postgres.log'), '-w', 'start'])
if (action === 'start') process.exit(0)

const connection = ['-h', root, '-p', '5432', '-U', userInfo().username]
const found = execFileSync(
  join(bin, 'psql'),
  [
    ...connection,
    '-XAt',
    '-d',
    'postgres',
    '-c',
    `SELECT 1 FROM pg_database WHERE datname = '${database}'`,
  ],
  { encoding: 'utf8' },
)
if (!found.trim()) run('createdb', [...connection, '--maintenance-db=postgres', database])
execFileSync('pnpm', ['--filter', '@rabbitry/db', 'exec', 'prisma', 'migrate', 'deploy'], {
  env: { ...process.env, DATABASE_URL: url.href },
  stdio: 'inherit',
})
if (!env.DATABASE_URL) {
  appendFileSync(
    envFile,
    (file && !file.endsWith('\n') ? '\n' : '') + 'DATABASE_URL=' + url.href + '\n',
    { mode: 0o600 },
  )
}
