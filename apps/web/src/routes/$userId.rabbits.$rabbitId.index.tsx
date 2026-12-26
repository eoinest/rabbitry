import { createFileRoute, notFound } from '@tanstack/react-router'
import { redirectRabbit } from '../paths'

// Preserve the owner when opening an older account-scoped bookmark.
export const Route = createFileRoute('/$userId/rabbits/$rabbitId/')({
  loader: ({ params }) => {
    if (!/^[a-f0-9]{32}$/.test(params.userId)) throw notFound()
    redirectRabbit(params.userId, params.rabbitId, 'detail')
  },
})
