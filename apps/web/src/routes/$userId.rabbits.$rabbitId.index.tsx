import { createFileRoute } from '@tanstack/react-router'
import { recordId } from '../paths'
import { RabbitPage } from '../Screen'

export const Route = createFileRoute('/$userId/rabbits/$rabbitId/')({
  component: Page,
})

function Page() {
  return <RabbitPage id={recordId(Route.useParams().rabbitId)} />
}
