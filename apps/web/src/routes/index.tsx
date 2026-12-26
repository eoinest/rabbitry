import { createFileRoute } from '@tanstack/react-router'
import { ListPage } from '../Screen'

export const Route = createFileRoute('/')({
  component: Page,
})

function Page() {
  return <ListPage kind="rabbits" />
}
