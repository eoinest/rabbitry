# RabbitTree

[Open RabbitTree](https://rabbitry-five.vercel.app) · [MIT license](LICENSE)

A free, open-source register for rabbit breeders. Open a rabbit and choose **Export** to download a three-generation pedigree as a **Horizontal tree PDF** or **IAGARB PDF**.

## Everyday use

- Use **Breeders** to save a name and optional address in your account. Choose a breeder or add one when editing a rabbit. Editing a breeder updates every linked rabbit. Choose **None** to unlink a rabbit. You can delete a breeder once no rabbits use it.
- Choose **Breeders → Merge breeders** to review similar names or select two breeders manually. Pick the name and address to keep, then confirm. All linked rabbits, including archived ones, move to the selected breeder. The other breeder is removed.
- The **Horizontal tree PDF** prints the tattoo, breed, breeder or farm name, and breeder address at the top. When a rabbit has no breeder details, the PDF uses your farm name and address from **Settings → General**.
- Under **Settings → General**, save your name, phone number, and personal addresses. The name defaults to your account name. Only the address in **Personal address** prints below the signature. Select **Use on pedigree** to swap in another address, then save. Clear any field to omit it.
- Choose a breed or enter a custom one. Browse offspring and restore imported archived rabbits.
- In a rabbit’s **Sire** and **Dam** fields, search by name or tattoo and choose a suggestion to link a rabbit. You can also type any text and leave the field without choosing. It stays plain text on the record and pedigree.
- Use **Edit → Delete rabbit** to remove one rabbit. Confirm the linked records first. Offspring, litters, and wool records remain with the direct links cleared. The original file on disk and previously downloaded backups are unchanged.
- Record litters, weaning counts, shearing dates, and wool weights.
- Select your profile photo → **Settings → Appearance** to choose units separately for **Body weight** (grams or pounds) and **Wool weight** (grams or ounces). RabbitTree saves each choice to your account automatically. Records and exports stay in grams.
- Search by name or tattoo. Use **Review** to find possible duplicates, inconsistent dates, ancestry loops, and unlinked wool records. RabbitTree keeps uncertain links for manual review.
- Select your profile photo → **Import database** or choose **Import file** on the empty register. Review the file counts, then choose **Import** for an empty register or **Add to herd** to add records alongside existing ones. Importing the same file again adds copies. Breeders with the same name and address are reused.

## Herd logo and rabbit photos

Under **Settings → General**, select **Upload logo** to show your herd logo in the header. To add photos, open a saved rabbit and select **Add photos**. Choose one or more JPEG, PNG, or WebP files, up to 16 photos per rabbit. Select a photo to enlarge it, browse the gallery, or remove it. Deleting a rabbit also removes its photos.

Images save immediately and are private to the signed-in account. RabbitTree stores resized copies in [Cloudflare R2](apps/server/setup.md#cloudflare-r2). Keep the originals. Database exports, including JSON backups, exclude images.

## Judging

Expand **Judging** on a rabbit’s page to add or review the judge, dates, location, comments, and IAGARB points. Each rabbit has one saved evaluation. The IAGARB PDF uses these saved values.

## Cage labels

Sign in, open a rabbit, and choose **Export → QR code → Download PNG**. The printable label includes the rabbit’s name. Scanning the code opens `/<userId>/<rabbitId>` and prompts you to sign in if needed, then returns to the rabbit. Only the owning account can open the record. The code omits search terms and filters.

RabbitTree assigns each rabbit a random UUID when you save it. Imported rabbits get new UUIDs. Existing cage labels keep working.

## Navigation

RabbitTree keeps the selected section, record, and view in the URL. Rabbit pages use `/{userId}/{rabbitId}` and edits use `/{userId}/rabbits/{rabbitId}/edit`. Search text, filters, and the number of visible rows survive refreshes and browser navigation. Links resolve against the signed-in account. Sharing a link does not grant access. Search text appears in browser history, so check the URL before sharing it.

## Storage and backups

Sign in with Google to use RabbitTree. Each account has its own versioned herd in PostgreSQL. Select your profile photo → **Export database** to download your herd. Choose **Full backup · JSON** to save all records. If you used an older version with browser storage, export your herd from that version and import the JSON after signing in. RabbitTree no longer reads or writes browser herds.

| Format              | Contents                                                                                                       |
| ------------------- | -------------------------------------------------------------------------------------------------------------- |
| RabbitTree JSON     | Full backup including breeders without linked rabbits                                                          |
| Rabbit Register XML | Rabbits, litters, and wool, with the source XML preserved for additional fields, contacts, and journal entries |
| Kintraks CSV        | Rabbits, including parent references and pedigree fields, for use with the standalone pedigree tool            |
| Horizontal tree PDF | Color-coded pedigree with parents, grandparents, and great-grandparents on one landscape page                  |
| IAGARB PDF          | Pedigree and performance history with judging, points, and wool records                                        |

Keep the original export. XML preserves source information the editor doesn't display and can include private contacts and notes. Missing source fields cannot be recovered. Negative wool IDs are not assumed to match positive rabbit IDs. New fields may use RabbitTree-specific XML tags. Compatibility with re-import into the Windows program has not been verified.

## Development

With Node 24, pnpm 10.33.0, PostgreSQL 17 tools, and [Google credentials and Turnstile test keys](apps/server/setup.md) in place, run these commands from the repository root.

```sh
pnpm dev:setup  # Once per checkout
pnpm dev        # Each time you start the app
```

Setup installs dependencies, prepares the local database, generates Prisma Client, and verifies the PDF template. After starting the app, open [RabbitTree](http://localhost:5173) and sign in. See the [development guide](docs/development.md) for Tailscale and test records.

See [the TanStack Start development guide](AGENTS.md) for project conventions and installed agent skills.

The [admin dashboard](apps/server/setup.md#separate-admin-deployment) runs as a separate deployment on its own hostname. It shares the register database and records each administrator visit.

Configure [production Turnstile and Google credentials](apps/server/setup.md#production-turnstile-setup) on the host before deploying. Vercel limits request and response sizes, so keep a snapshot under 4.5 MB on Vercel.

```sh
pnpm fmt
pnpm check
pnpm exec playwright install chromium
# Starts its own isolated test server
pnpm exec playwright test
```

Run `pnpm lint:oxford-comma` to check for missing Oxford commas in JSX text, strings, and template literals. The rule also runs in `pnpm lint` and `pnpm check`. Review [lists split across markup or built at runtime](.agents/skills/use-oxford-comma/SKILL.md) manually.

Run `pnpm lint:greebling` to check for decorative subtitles. The same rule runs in `pnpm lint` and `pnpm check`. It flags static text directly after JSX headings. Let the heading lead straight to the content or actions. Keep necessary instructions near the relevant control.

Set `RABBITRY_XML` to an absolute path outside the repository to include an optional local XML round-trip test. Keep real data and credentials out of commits.

## Public guides

`pnpm dev` serves the register and [guides](http://localhost:5173/docs) together. To work on guides alone, run `pnpm docs:dev` and open [localhost:3001/docs](http://localhost:3001/docs). Edit [the MDX files](apps/docs/content/docs) and run `pnpm docs:build`. This build needs no database or app credentials.

On Vercel, import this repository as a second project named `rabbitry-docs` with root directory `apps/docs` and access to the workspace files outside that directory. In [Microfrontends](https://vercel.com/docs/microfrontends/quickstart), group it with `rabbitry` as the default app and set the child route to `/docs`. Deploy the [routing configuration](microfrontends.json) with the default app. The guides, search index, and assets share the `/docs` prefix.

## Project structure

- `apps/web` runs TanStack Start with React, file-based routes, server functions, and a Nitro production build.
- `apps/server` shares Google OAuth, session, and account storage logic between server functions and HTTP routes.
- `packages/core` handles records, import, export, and review.
- `packages/db` contains the Prisma schema, migrations, and PostgreSQL store.
- `packages/iagarb` contains the pedigree and PDF tools.
- `packages/lints` contains RabbitTree’s custom Oxlint rules and their tests.
- Vercel builds the register from the repository root. Nitro emits the server function and static assets together.

The pedigree builder, CSV parser, and PDF renderer adapt [eoinest/iagarb-pedigree](https://github.com/eoinest/iagarb-pedigree/tree/d69be17bf043496cc98a473e5af01680f506815f) under its MIT license. The blank form is © IAGARB and excluded from the code license. Development and production builds retrieve the pinned form and verify its checksum.

The horizontal tree embeds [Inter](https://rsms.me/inter/) under the [SIL Open Font License](apps/web/public/inter-license.txt).
