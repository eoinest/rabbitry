import { createFileRoute } from '@tanstack/react-router'
import { recordId } from '../paths'
import { PedigreePage } from '../Screen'

export const Route = createFileRoute('/$userId/rabbits/$rabbitId/pedigree')({
  component: Page,
})

function Page() {
  return <PedigreePage id={recordId(Route.useParams().rabbitId)} />
}
