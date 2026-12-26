# Rabbitry development

Use Node 24 and pnpm 10.33.0. Run `pnpm install` from the repository root. The first launch downloads and verifies the blank pedigree PDF.

## Test the UI with fictional records

Run `pnpm dev:seed` and open [the seeded app](http://127.0.0.1:5174/). The first visit loads six rabbits across three generations, one litter and one wool record from [Fern Lane](../e2e/fixtures/fern-lane.json). Open Poppy to check a pedigree.

- Edits persist in IndexedDB across reloads and server restarts. Each browser and origin has its own copy. Use the same hostname each time.
- To start over, open [the reset link](http://127.0.0.1:5174/?reset) and confirm. Cancel keeps your changes. Reset only replaces this browser’s seeded herd.
- This command runs TanStack Start on loopback. It skips the account API, Google sign-in, Prisma and PostgreSQL. The production build excludes the seed module and fixture.

## Test on a phone over Tailscale

Connect both devices to your tailnet. Check `tailscale serve status` and use a free HTTPS port. [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) follows your tailnet access rules, so limit access to trusted devices before sharing a development server.

1. In one terminal start a foreground proxy. Leave it running while testing.

   ```sh
   tailscale serve --https=5174 http://127.0.0.1:5174
   ```

2. In another terminal start the seeded server. Replace the example with the exact hostname printed by Serve, without the scheme or port. Stop any existing seeded process first.

   ```sh
   __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=mini.example.ts.net pnpm dev:seed
   ```

3. Open the HTTPS URL printed by Serve on your phone. Append `/?reset` to reset that device’s copy. Press Ctrl+C in each terminal to stop the proxy and server.

Keep [Vite’s host check](https://vite.dev/config/server-options.html#server-allowedhosts) enabled. Use Serve for private access. Funnel would make the server public.

## Run the full app

Run `pnpm db:generate` and then `pnpm dev`. Open [the regular app](http://localhost:5173/). TanStack Start serves the app and API on the same origin. Signed-out use requires no credentials. For account testing, follow the [server setup guide](../apps/server/setup.md) with a development database and development Google credentials.

To load fictional records into a specific development account, check the account and origin first, then use **Import file** with the Fern Lane JSON above. An import replaces the selected herd. Back up any data you want to keep.

## Verify changes

Run `pnpm check` for lint, unit tests, type checking and the production build. Install Chromium once with `pnpm exec playwright install chromium`. Run `pnpm exec playwright test` to start an isolated app with test accounts. To check the seeded workflow separately, start `pnpm dev:seed` and run

```sh
RABBITRY_SEED_URL=http://127.0.0.1:5174 pnpm exec playwright test e2e/seed.spec.ts
```
