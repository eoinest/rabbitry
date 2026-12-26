import { emptyHerd } from '@rabbitry/core/model'

// Seeded development is browser-only, even with account credentials in the environment.
function unavailable() {
  throw new Error('Accounts are disabled in seeded development.')
}

export function runtime() {
  return {
    initial: () => ({
      session: { configured: false, user: null },
      snapshot: { version: 0, data: emptyHerd() },
    }),
    api: () => new Response(null, { status: 404 }),
    save: unavailable,
    logout: unavailable,
  }
}
