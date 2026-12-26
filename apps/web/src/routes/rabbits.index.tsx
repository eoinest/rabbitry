import { createFileRoute } from '@tanstack/react-router'
import { ListPage } from '../Screen'

export const Route = createFileRoute('/rabbits/')({
  component: Page,
})

function Page() {
  return <ListPage kind="rabbits" />
}
