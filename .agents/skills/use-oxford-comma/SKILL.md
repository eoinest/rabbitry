---
name: use-oxford-comma
description: Use when writing or reviewing English interface copy and documentation for Oxford commas, including placeholders, accessible labels, and validation messages.
---

# Use the Oxford comma

In a list of three or more items, put a comma before the final `and`, `or`, or `nor`. Keep two-item pairs together.

- Search placeholder — “Name, tattoo, or breed”
- Export description — “Rabbits, litters, and wool records”
- Two choices — “Name or tattoo”

Read the complete sentence when markup or interpolation splits a list. In “After import, review and save,” the first comma ends an introduction. Leave the pair alone. Preserve quoted text, user data, and machine-readable formats.

In RabbitTree, run `pnpm lint:oxford-comma` for static copy. Manually check Markdown and lists assembled at runtime.
