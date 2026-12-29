---
name: write-simple-docs
description: Use when writing, simplifying, or wiring up RabbitTree’s public Fumadocs guides under /docs.
---

# Write simple guides

Give the reader the shortest safe path to one result.

- Check the workflow in `apps/web/src` or its Playwright tests. Use the exact control labels in **bold**.
- Name the task with a verb. Start with the first action. Use short numbered steps when order matters.
- Keep a detail only if it changes what the reader does or prevents a mistake. Put warnings before the action. Skip introductions, field inventories, and recaps.
- Read the steps on a phone. Cut every line the reader can do without.

## Wire up the guide

Edit the matching MDX file in `apps/docs/content/docs`. For a new task, add a file with a short slug, a `title`, and a Lucide `icon`. List its slug once in `meta.json` under the closest heading. Fumadocs builds the page and search index from the same source.

Keep guides public on the separate docs deployment. Use `/docs/<slug>` for guide links and plain anchors when crossing between the register and docs. Keep account data out of examples and URLs.

Run `pnpm docs:build`. Check the guide from the index and search, reload its URL, and follow the steps against the app.
