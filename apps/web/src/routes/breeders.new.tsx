import { createFileRoute } from '@tanstack/react-router'
import { EditPage } from '../Screen'

export const Route = createFileRoute('/breeders/new')({
  component: Page,
})

function Page() {
  return <EditPage kind="breeders" />
}
