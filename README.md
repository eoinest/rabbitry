# Rabbitry

[Open Rabbitry](https://rabbitry-five.vercel.app) · [MIT license](LICENSE)

A free, open-source register for rabbit breeders. Select a rabbit and choose **Pedigree** to prepare an editable three-generation IAGARB PDF. Edits in the print preview apply only to the PDF.

## Everyday use

- Choose a breed or enter a custom one. Link parents by ID, browse offspring and restore imported archived rabbits.
- Use **Edit → Delete rabbit** to remove one rabbit. Confirm the linked records first. Offspring, litters and wool records remain with the direct links cleared. The original file on disk and previously downloaded backups are unchanged.
- Record litters, weaning counts, shearing dates and wool weights.
- Search by name or tattoo. Use **Review** to find possible duplicates, inconsistent dates, ancestry loops and unlinked wool records. Rabbitry keeps uncertain links for manual review.
- Choose **Import file** on the empty screen or use the arrow menu above the list. Confirm the counts before replacing a herd.

## Navigation

Rabbitry keeps the selected section, record and view in the URL. For example, `/rabbits/5/pedigree` opens rabbit 5’s pedigree and `/wool/3/edit` edits shearing 3. Search text, filters and the number of visible rows survive refreshes and browser navigation. Links resolve against the current account or browser. Sharing a link does not grant access. Search text appears in browser history, so check the URL before sharing it.

## Storage and backups

Signed-out records live in IndexedDB in this browser. Clearing site data or using private browsing can erase them. Download a **Full backup · JSON** before switching browsers or replacing records. A signed-in account uses its own versioned snapshot on Neon. Local records stay separate. To transfer them, back up before signing in and then import the JSON into the account.

| Format              | Contents                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| Rabbitry JSON       | Full backup for restoring in Rabbitry                                                                        |
| Rabbit Register XML | Rabbits, litters and wool, with the source XML preserved for additional fields, contacts and journal entries |
| Kintraks CSV        | Rabbits, including parent references and pedigree fields, for use with the standalone pedigree tool          |
| IAGARB PDF          | Printable pedigree for one rabbit                                                                            |

Keep the original export. XML preserves source information the editor doesn't display and can include private contacts and notes. Missing source fields cannot be recovered. Negative wool IDs are not assumed to match positive rabbit IDs. New fields may use Rabbitry-specific XML tags. Compatibility with re-import into the Windows program has not been verified.

## Development

Use Node 24 and pnpm 10.33.0. For UI testing, run `pnpm install` and `pnpm dev:seed`, then open [the seeded app](http://127.0.0.1:5174/). It runs without a database or API keys. See the [development guide](docs/development.md) for resetting records and testing on a phone over Tailscale.

To run the full app locally, use

```sh
pnpm install
pnpm db:generate
pnpm dev
```

Open http://localhost:5173. See [the TanStack Start development guide](AGENTS.md) for project conventions, official documentation and installed agent skills. To test with fictional records, use **Import file** in an empty, signed-out development browser and select [fern-lane.json](e2e/fixtures/fern-lane.json). Changes persist in that browser. Reimporting the fixture replaces the current herd.

For Google sign-in and Neon sync, follow the [server setup guide](apps/server/setup.md). The Google OAuth client must use the site's exact origin followed by `/api/callback`. Configure production secrets on the host. Vercel limits request and response sizes, so keep a snapshot under 4.5 MB on Vercel.

```sh
pnpm fmt
pnpm check
pnpm exec playwright install chromium
# Starts its own isolated test server
pnpm exec playwright test
```

Run `pnpm lint:greebling` to check for decorative subtitles. The same rule runs in `pnpm lint` and `pnpm check`. It flags static text directly after JSX headings. Let the heading lead straight to the content or actions. Keep necessary instructions near the relevant control.

Set `RABBITRY_XML` to an absolute path outside the repository to include an optional local XML round-trip test. Keep real data and credentials out of commits.

## Project structure

- `apps/web` runs TanStack Start with React, file-based routes, server functions and a Nitro production build.
- `apps/server` shares Google OAuth, session and account storage logic between server functions and HTTP routes.
- `packages/core` handles records, import, export and review.
- `packages/db` contains the Prisma schema, migrations and PostgreSQL store.
- `packages/iagarb` contains the pedigree and PDF tools.
- `packages/lints` contains Rabbitry’s custom Oxlint rules and their tests.
- Vercel builds from the repository root. Nitro emits the server function and static assets together.

The pedigree editor, CSV parser and PDF renderer adapt [eoinest/iagarb-pedigree](https://github.com/eoinest/iagarb-pedigree/tree/d69be17bf043496cc98a473e5af01680f506815f) under its MIT license. The blank form is © IAGARB and excluded from the code license. Development and production builds retrieve the pinned form and verify its checksum.
