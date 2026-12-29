# RabbitTree development

With [Google credentials, Turnstile test keys, and PostgreSQL tools](../apps/server/setup.md) in place, run `pnpm dev:setup` once per checkout. It prepares the environment and exits without launching the app. Rerun it after dependency or database schema changes.

To start the TanStack Start server, run

```sh
pnpm dev
```

Open [RabbitTree](http://localhost:5173) and sign in with Google. Development uses the same account API and PostgreSQL schema as production. The local database keeps development records separate from production.

## Phone access over Tailscale

Connect the Mac and phone to the same tailnet. For a one-time setup, check that HTTPS port 5173 is free with `tailscale serve status`, then run

```sh
tailscale serve --bg --https=5173 http://127.0.0.1:5173
```

Use the exact HTTPS origin printed by Serve, including the port. For example, if the origin is `https://mini.example.ts.net:5173`

- Add `DEV_TAILNET_ORIGIN=https://mini.example.ts.net:5173` to the root `.env`.
- Register `https://mini.example.ts.net:5173/api/callback` as a second redirect URI for the development OAuth client.

Run `pnpm dev`, open that HTTPS origin on the phone, and sign in. Localhost and the phone have separate sessions. The same Google account sees the same development herd on both.

Serve stays configured across restarts. To remove the mapping, run `tailscale serve --https=5173 off`.

## Test records

Sign in to an empty development account and use **Import file** with [Fern Lane](../e2e/fixtures/fern-lane.json). It contains six fictional rabbits across three generations, one litter, and one wool record. Importing adds these records to your herd each time.

## Verification

Run `pnpm check` for lint, unit tests, type checking, and the production build. Install Chromium once with `pnpm exec playwright install chromium`. Run `pnpm exec playwright test` to launch an isolated test server with temporary accounts.
