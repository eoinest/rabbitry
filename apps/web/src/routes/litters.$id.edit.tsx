import { createFileRoute } from '@tanstack/react-router'
import { recordId } from '../paths'
import { EditPage } from '../Screen'

export const Route = createFileRoute('/litters/$id/edit')({
  component: Page,
})

function Page() {
  return <EditPage kind="litters" id={recordId(Route.useParams().id)} />
}
