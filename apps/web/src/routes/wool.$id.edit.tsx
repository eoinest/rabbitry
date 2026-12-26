import { createFileRoute } from '@tanstack/react-router'
import { recordId } from '../paths'
import { EditPage } from '../Screen'

export const Route = createFileRoute('/wool/$id/edit')({
  component: Page,
})

function Page() {
  return <EditPage kind="wool" id={recordId(Route.useParams().id)} />
}
