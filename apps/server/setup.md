# Google sign-in and PostgreSQL

Development and production use the same Google sign-in, session cookies and account API. Use separate credentials and databases for development and production.

## Development

1. Install Node 24, pnpm 10.33.0 and the PostgreSQL 17 server tools. On macOS, use `brew install postgresql@17`. On Linux, install the server package. If `pg_config --bindir` does not locate the tools, set `PG_BINDIR` to the PostgreSQL bin directory.
2. In [Google Cloud](https://developers.google.com/identity/protocols/oauth2/web-server), create a Web application OAuth client for development. Enable email, profile and OpenID scopes. Register `http://localhost:5173/api/callback` as a redirect URI. Add your account as a test user if the app is in testing.
3. Put the credentials in the ignored `.env` at the repository root or export them in your shell.

```dotenv
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

Run `pnpm dev:setup` once as a regular user. It installs dependencies, prepares PostgreSQL, verifies the PDF template and generates Prisma Client. Rerun setup after dependency or database schema changes.

By default, setup creates a private PostgreSQL cluster under `~/.local/share/rabbitry`, starts it, creates `rabbitry_dev`, applies pending migrations and adds the Unix socket URL to `.env`. All checkouts under the same OS account share this database. It uses local peer authentication and has no TCP listener. Startup preserves existing accounts and herds.

Run `pnpm dev` to start the app. It starts the existing private cluster if needed, then launches TanStack Start. Open [RabbitTree](http://localhost:5173) and sign in. The app, server functions and API share one origin. Restart after changing the environment. PostgreSQL stays running after the app exits. Use `pnpm db:stop` to stop the private cluster.

If you set a custom `DATABASE_URL`, setup skips local PostgreSQL and automatic migrations. Use a dedicated development database and run `pnpm db:migrate` against its direct connection before first use and after schema changes.

See [phone access over Tailscale](../../docs/development.md#phone-access-over-tailscale) to add an HTTPS development origin.

## Hosting

Set the environment variables in your host's secret manager. Use your site's HTTPS address as APP_ORIGIN and register its exact `/api/callback` URL in Google Cloud. Run `pnpm build`, apply migrations with `pnpm db:migrate`, then run `NODE_ENV=production pnpm start` behind HTTPS. Nitro serves the application on PORT (default 3000). Keep these variables out of Vite's client environment.

Each account has one versioned JSON snapshot, limited to 10 MB per request. The HTTP API returns 409 for a stale write. The editor keeps the draft and displays a conflict message. The server identifies the owner from the verified Google subject. It stores hashed session tokens with a 14-day expiration. Logout revokes the session. Each save replaces the prior snapshot, so keep independent backups.

## Verification

`pnpm --filter @rabbitry/server test` exercises the HTTP routes with in-memory provider and database doubles. For a live check, sign in with two test accounts in separate browser profiles. Save different rabbits in each, reload, and verify each account sees only its own data. Then edit in two tabs of one account and verify the second stale save fails.

## Vercel

Deploy from the repository root with Vercel's system environment variables enabled. Set APP_ORIGIN to the production domain or use the VERCEL_PROJECT_PRODUCTION_URL fallback. Configure Google and the Neon pooled DATABASE_URL in production, then register the exact HTTPS callback in Google Cloud.

Vercel runs `pnpm build:vercel`. After the app builds successfully, only `VERCEL_ENV=production` runs `prisma migrate deploy`. The migration uses DATABASE_URL_UNPOOLED if set, otherwise it uses DATABASE_URL and removes the pooler suffix from standard Neon hosts. A migration failure blocks the release. Preview builds and `pnpm build` leave the database unchanged.

Commit migration SQL with schema changes. Keep migrations compatible with the running release because the previous code can still serve requests during deployment and rolling back the app does not undo database changes.

The [TanStack Start hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) describes the Nitro integration. Our build emits the static assets and Node function in the repository root under `.vercel/output`. [Vercel's function limit](https://vercel.com/docs/functions/limitations) caps requests and responses at 4.5 MB, including HTML and serialized route data. Allow room for both in the rendered response. Use a standalone server if you need larger snapshots.
