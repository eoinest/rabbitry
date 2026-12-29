# Google sign-in, Cloudflare Turnstile, and PostgreSQL

Development and production use the same Google sign-in, session cookies, and account API. Use separate credentials and databases for development and production.

## Development

1. Install Node 24, pnpm 10.33.0, and the PostgreSQL 17 server tools. On macOS, use `brew install postgresql@17`. On Linux, install the server package. If `pg_config --bindir` does not locate the tools, set `PG_BINDIR` to the PostgreSQL bin directory.
2. In [Google Cloud](https://developers.google.com/identity/protocols/oauth2/web-server), create a Web application OAuth client for development. Enable email, profile, and OpenID scopes. Register `http://localhost:5173/api/callback` as a redirect URI. Add your account as a test user if the app is in testing.
3. Put your Google credentials and Cloudflare’s [public test pair](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) in the ignored `.env` at the repository root or export them in your shell. These Turnstile keys work on localhost and the development tailnet. They require network access but no Cloudflare account.

```dotenv
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
TURNSTILE_SITE_KEY=1x00000000000000000000AA
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

Run `pnpm dev:setup` once as a regular user. It installs dependencies, prepares PostgreSQL, verifies the PDF template, and generates Prisma Client. Rerun setup after dependency or database schema changes.

By default, setup creates a private PostgreSQL cluster under `~/.local/share/rabbitry`, starts it, creates `rabbitry_dev`, applies pending migrations, and adds the Unix socket URL to `.env`. All checkouts under the same OS account share this database. It uses local peer authentication and has no TCP listener. Startup preserves existing accounts and herds.

Run `pnpm dev` to start the app. It starts the existing private cluster if needed, then launches TanStack Start. Open [RabbitTree](http://localhost:5173) and sign in. The app, server functions, and API share one origin. Restart after changing the environment. PostgreSQL stays running after the app exits. Use `pnpm db:stop` to stop the private cluster.

If you set a custom `DATABASE_URL`, setup skips local PostgreSQL and automatic migrations. Use a dedicated development database and run `pnpm db:migrate` against its direct connection before first use and after schema changes.

See [phone access over Tailscale](../../docs/development.md#phone-access-over-tailscale) to add an HTTPS development origin.

## Production Turnstile setup

1. In the Cloudflare account for your deployment, [create a Turnstile widget](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) named **RabbitTree sign-in**. Choose the [Free plan](https://developers.cloudflare.com/turnstile/plans/) and **Managed** mode. Leave pre-clearance disabled.
2. Add the exact public hostname from `APP_ORIGIN` or the production domain fallback, such as `rabbitry-five.vercel.app`. Omit the scheme, port, and path. Keep localhost and development hosts off the production widget. Use a separate widget for any other environment that needs real challenges.
3. Before deploying, set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` in the host’s production environment. On Vercel use the project’s Production scope and store the secret as a Secret. Redeploy after changes. Never prefix either variable with `VITE_`. Only the site key is rendered on the sign-in page.
4. Open a private rabbit link in a signed-out browser. Complete verification and Google sign-in with the owning account. Confirm you return to that rabbit. If a content security policy is in use, allow `https://challenges.cloudflare.com` for the widget script and frame. Allow outbound HTTPS to the same host on the server.

Visiting `/api/login` displays the challenge. The widget submits the token in a same-origin POST. The server checks [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) for success, the configured hostname, and the `login` action before issuing the signed OAuth cookie. An expired or rejected token requires a fresh challenge. Missing keys or test keys in production disable new sign-ins. Existing sessions and silent account photo refreshes continue to work. Only the development test pair above accepts Cloudflare’s test hostname and missing action.

## Hosting

Set the environment variables in your host's secret manager. Use your site's HTTPS address as APP_ORIGIN and register its exact `/api/callback` URL in Google Cloud. Run `pnpm build`, apply migrations with `pnpm db:migrate`, then run `NODE_ENV=production pnpm start` behind HTTPS. Nitro serves the application on PORT (default 3000). Keep these variables out of Vite's client environment.

Each account has one versioned JSON snapshot, limited to 10 MB per request. The HTTP API returns 409 for a stale write. The editor keeps the draft and displays a conflict message. The server identifies the owner from the verified Google subject. It stores hashed session tokens with a 14-day expiration. Logout revokes the session. Each save replaces the prior snapshot, so keep independent backups.

## Cloudflare R2

Image uploads require a private [R2 Standard bucket](https://developers.cloudflare.com/r2/get-started/) with automatic location and a [bucket-scoped Object Read & Write token](https://developers.cloudflare.com/r2/api/tokens/). Keep public access off. The server handles R2 requests, so browser CORS rules are unnecessary. Use separate buckets for development and production.

Set these server-only values in the root `.env` for development and in the host’s environment settings for production. Restart or redeploy after changes. Use the S3 access keys from token creation.

```dotenv
R2_ACCOUNT_ID=your-cloudflare-account-id
R2_BUCKET=rabbittree-images
R2_ACCESS_KEY_ID=your-access-key-id
R2_SECRET_ACCESS_KEY=your-secret-access-key
```

Apply the database migrations as usual. PostgreSQL stores the image IDs with each herd version. The app authorizes each read and streams the private WebP file from R2. Photos have a maximum long edge of 1600 pixels and logos 512 pixels. The browser resizes files over 4 MiB before upload. Account exports exclude images. Back up the bucket alongside PostgreSQL.

Monitor [R2 storage and request usage](https://developers.cloudflare.com/r2/pricing/) and hosting bandwidth. A failed object deletion logs the unused key for cleanup. Check the herd’s current image IDs before deleting any unused object.

## Verification

`pnpm --filter @rabbitry/server test` exercises the HTTP routes with in-memory provider and database doubles. `pnpm exec playwright test` uses an isolated widget and verifier without live credentials. For a live check, sign in with two test accounts in separate browser profiles. Save different rabbits in each, reload, and verify each account sees only its own data. Then edit in two tabs of one account and verify the second stale save fails.

## Vercel

Deploy from the repository root with Vercel's system environment variables enabled. Set APP_ORIGIN to the production domain or use the VERCEL_PROJECT_PRODUCTION_URL fallback. Configure Google and the Neon pooled DATABASE_URL in production, then register the exact HTTPS callback in Google Cloud.

Vercel runs `pnpm build:vercel`. After the app builds successfully, only `VERCEL_ENV=production` runs `prisma migrate deploy`. The migration uses DATABASE_URL_UNPOOLED if set, otherwise it uses DATABASE_URL and removes the pooler suffix from standard Neon hosts. A migration failure blocks the release. Preview builds and `pnpm build` leave the database unchanged.

Commit migration SQL with schema changes. Keep migrations compatible with the running release because the previous code can still serve requests during deployment and rolling back the app does not undo database changes.

The [TanStack Start hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) describes the Nitro integration. Our build emits the static assets and Node function in the repository root under `.vercel/output`. [Vercel's function limit](https://vercel.com/docs/functions/limitations) caps requests and responses at 4.5 MB, including HTML and serialized route data. Allow room for both in the rendered response. Use a standalone server if you need larger snapshots.

## Separate admin deployment

1. Deploy the public project first. It applies the shared database migrations and records the verified Google profile on each sign-in. Leave `RABBITRY_DEPLOYMENT` unset there.
2. Create a second Vercel project from the same repository root and set `RABBITRY_DEPLOYMENT=admin` at build time. Use the same public `APP_ORIGIN` in both projects. Set `ADMIN_ORIGIN` in both projects to the dashboard’s exact HTTPS origin, such as `https://rabbitry-admin.vercel.app`. With a custom domain, you can omit this variable and attach `admin.<domain-name>`. Both `https://example.com` and `https://www.example.com` then give the dashboard `https://admin.example.com`. Keep the repository's build command. The admin project skips migrations.
3. Generate a random 32-byte key and save the same value as `ADMIN_SERVICE_KEY` in both projects’ Production environments. Keep the key out of previews. Redeploy the public project first, then the dashboard. The dashboard calls the public project’s server over HTTPS. The database, Cloudflare R2, and Google credentials stay in the public project. The key authenticates the server connection. Access to account data also requires an approved Google session.
4. Verify that an unrelated Google identity receives a 403 and the approved identity opens **Accounts** at the admin origin. The server checks the verified address against a single SHA-256 digest pinned in [runtime.ts](src/runtime.ts). The public deployment and other hostnames cannot enable admin access.

Admin sign-in opens the Google account chooser directly. The public site still requires Turnstile for regular sign-in. Google sends the authorization response to the existing public callback. For admin flows, it redirects to the configured dashboard callback, which checks the admin cookie and signed state before exchanging the code. The public callback never creates a public session for an admin flow.

For a standalone dashboard without the shared service, omit `ADMIN_SERVICE_KEY`, configure PostgreSQL, R2, and Google credentials on the admin server, and register its own `/api/callback` with Google. `pnpm build:admin` creates a separate artifact in `apps/web/.output-admin`. Run `pnpm start:admin` behind the configured HTTPS host. Preserve the original Host header.

Admin sessions last one hour. Search by name, email, farm, or account ID. Older accounts with no remaining Google profile show their ID until the next sign-in. Choose **Open** and confirm to work in the actual register for up to 15 minutes. All tabs on the admin host share the visit. Changes persist for the owner. **Exit account** returns to the directory. **Sign out** ends the admin session. The public site's session is independent.

PostgreSQL records the Google subject of the administrator, the target account ID, the start time, and the expiration in `AdminAccess`. Explicit exits and sign-outs also record an end time. The log tracks visits, not individual field changes.
