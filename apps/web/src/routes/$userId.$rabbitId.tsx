import { createFileRoute, notFound } from '@tanstack/react-router'
import { redirectRabbit } from '../paths'

// Keep the original account on links from previously printed cage labels.
export const Route = createFileRoute('/$userId/$rabbitId')({
  loader: ({ params }) => {
    if (!/^[a-f0-9]{32}$/.test(params.userId)) throw notFound()
    redirectRabbit(params.userId, params.rabbitId, 'detail')
  },
})
