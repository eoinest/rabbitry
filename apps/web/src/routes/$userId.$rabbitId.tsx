import { createFileRoute, notFound, redirect } from '@tanstack/react-router'
import { loginHref, recordId } from '../paths'
import { RabbitPage } from '../Screen'

export const Route = createFileRoute('/$userId/$rabbitId')({
  loader: async ({ params, location, parentMatchPromise }) => {
    if (!/^[a-f0-9]{32}$/.test(params.userId)) throw notFound()
    const { loaderData } = await parentMatchPromise
    if (loaderData?.session.configured && !loaderData.session.user)
      throw redirect({ href: loginHref(location.href), reloadDocument: true })
  },
  component: Page,
})

function Page() {
  const { userId, rabbitId } = Route.useParams()
  return <RabbitPage userId={userId} id={recordId(rabbitId)} />
}
