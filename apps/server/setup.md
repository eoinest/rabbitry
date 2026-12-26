# Google sign-in and Neon sync

You can run Rabbitry locally without credentials. The server leaves sign-in disabled until all three secrets are available. Signed-out visitors cannot access the database.

## Development

1. Create a [Neon PostgreSQL project](https://neon.com/docs/guides/prisma) and copy its connection URL. Use a dedicated database. The direct connection URL works for both migrations and a single server.
2. In [Google Cloud](https://developers.google.com/identity/protocols/oauth2/web-server), configure an OAuth consent screen with email, profile and OpenID scopes. Create a Web application client. Add `http://localhost:5173/api/callback` as an authorized redirect URI. In testing mode, add your account as a test user.
3. Set these values in a private `.env` in the repository root. TanStack Start serves the UI, server functions and HTTP endpoints on the same origin.

```dotenv
APP_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
```

4. From the repository root, run `pnpm install`, `pnpm db:generate`, `pnpm db:migrate`, then `pnpm dev`. Open `http://localhost:5173`. Keep the hostname and port identical to the configured origin.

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
