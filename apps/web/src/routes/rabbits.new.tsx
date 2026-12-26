import { createFileRoute } from '@tanstack/react-router'
import { EditPage } from '../Screen'

export const Route = createFileRoute('/rabbits/new')({
  component: Page,
})

function Page() {
  return <EditPage kind="rabbits" />
}
