import { createFileRoute } from '@tanstack/react-router'
import { redirectRabbit } from '../paths'

export const Route = createFileRoute('/rabbits/$id/pedigree')({
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    redirectRabbit(loaderData?.session.user?.id, params.id, 'pedigree')
  },
})
