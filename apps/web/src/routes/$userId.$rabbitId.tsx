import { createFileRoute, redirect } from '@tanstack/react-router'
import { loginHref, validateRabbitPath } from '../paths'
import { RabbitPage } from '../Screen'

export const Route = createFileRoute('/$userId/$rabbitId')({
  loader: async ({ params, location, parentMatchPromise }) => {
    validateRabbitPath(params)
    const { loaderData } = await parentMatchPromise
    if (loaderData?.session.configured && !loaderData.session.user)
      throw redirect({ href: loginHref(location.href), reloadDocument: true })
  },
  component: Page,
})

function Page() {
  const { userId, rabbitId } = Route.useParams()
  return <RabbitPage userId={userId} id={rabbitId} />
}
