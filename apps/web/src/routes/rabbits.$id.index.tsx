import { createFileRoute } from '@tanstack/react-router'
import { recordId } from '../paths'
import { RabbitPage } from '../Screen'

export const Route = createFileRoute('/rabbits/$id/')({
  component: Page,
})

function Page() {
  return <RabbitPage id={recordId(Route.useParams().id)} />
}
