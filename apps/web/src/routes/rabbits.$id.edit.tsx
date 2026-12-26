import { createFileRoute } from '@tanstack/react-router'
import { recordId } from '../paths'
import { EditPage } from '../Screen'

export const Route = createFileRoute('/rabbits/$id/edit')({
  component: Page,
})

function Page() {
  return <EditPage kind="rabbits" id={recordId(Route.useParams().id)} />
}
