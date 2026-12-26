import { createFileRoute, redirect } from '@tanstack/react-router'
import { rabbitTarget, recordId } from '../paths'

export const Route = createFileRoute('/rabbits/$id/')({
  loader: async ({ params, parentMatchPromise }) => {
    const { loaderData } = await parentMatchPromise
    const user = loaderData?.session.user
    if (user)
      throw redirect({ ...rabbitTarget(user.id, recordId(params.id)), search: true, replace: true })
  },
})
