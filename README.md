# Rabbitry

[Open Rabbitry](https://rabbitry-five.vercel.app) · [MIT license](LICENSE)

A free, open-source register for rabbit breeders. Select a rabbit and choose **Pedigree** to prepare an editable three-generation IAGARB PDF. Edits in the print preview apply only to the PDF.

## Everyday use

- Choose a breed or enter a custom one. Link parents by ID, browse offspring and restore imported archived rabbits.
- Use **Edit → Delete rabbit** to remove one rabbit. Confirm the linked records first. Offspring, litters and wool records remain with the direct links cleared. The original file on disk and previously downloaded backups are unchanged.
- Record litters, weaning counts, shearing dates and wool weights.
- Search by name or tattoo. Use **Review** to find possible duplicates, inconsistent dates, ancestry loops and unlinked wool records. Rabbitry keeps uncertain links for manual review.
- Choose **Import file** on the empty screen or use the arrow menu above the list. Confirm the counts before replacing a herd.

## Storage and backups

Sign in with Google to use Rabbitry. Each account has its own versioned herd in PostgreSQL. Download a **Full backup · JSON** before replacing records. If you used an older version with browser storage, export your herd from that version and import the JSON after signing in. Rabbitry no longer reads or writes browser herds.

| Format              | Contents                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| Rabbitry JSON       | Full backup for restoring in Rabbitry                                                                        |
| Rabbit Register XML | Rabbits, litters and wool, with the source XML preserved for additional fields, contacts and journal entries |
| Kintraks CSV        | Rabbits, including parent references and pedigree fields, for use with the standalone pedigree tool          |
| IAGARB PDF          | Printable pedigree for one rabbit                                                                            |

Keep the original export. XML preserves source information the editor doesn't display and can include private contacts and notes. Missing source fields cannot be recovered. Negative wool IDs are not assumed to match positive rabbit IDs. New fields may use Rabbitry-specific XML tags. Compatibility with re-import into the Windows program has not been verified.

## Development

With Node 24, pnpm 10.33.0, PostgreSQL 17 tools and [development Google credentials](apps/server/setup.md) in place, run these commands from the repository root.

```sh
pnpm dev:setup  # Once per checkout
pnpm dev        # Each time you start the app
```

Setup installs dependencies, prepares the local database, generates Prisma Client and verifies the PDF template. After starting the app, open [Rabbitry](http://localhost:5173) and sign in. See the [development guide](docs/development.md) for Tailscale and test records.

Configure production secrets on the host. Vercel limits request and response sizes, so keep a snapshot under 4.5 MB on Vercel.

```sh
pnpm fmt
pnpm check
pnpm exec playwright install chromium
# With the app running
pnpm exec playwright test
```

Run `pnpm lint:greebling` to check for decorative subtitles. The same rule runs in `pnpm lint` and `pnpm check`. It flags static text directly after JSX headings. Let the heading lead straight to the content or actions. Keep necessary instructions near the relevant control.

Set `RABBITRY_XML` to an absolute path outside the repository to include an optional local XML round-trip test. Keep real data and credentials out of commits.

## Project structure

- `apps/web` contains the React and Vite UI.
- `apps/server` handles Google OAuth, cookies and account access.
- `packages/core` handles records, import, export and review.
- `packages/db` contains the Prisma schema, migrations and PostgreSQL store.
- `packages/iagarb` contains the pedigree and PDF tools.
- `packages/lints` contains Rabbitry’s custom Oxlint rules and their tests.
- `api` adapts the server for Vercel. The deployment root is the repository root.

The pedigree editor, CSV parser and PDF renderer adapt [eoinest/iagarb-pedigree](https://github.com/eoinest/iagarb-pedigree/tree/d69be17bf043496cc98a473e5af01680f506815f) under its MIT license. The blank form is © IAGARB and excluded from the code license. Development and production builds retrieve the pinned form and verify its checksum.
