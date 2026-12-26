import { createFileRoute } from '@tanstack/react-router'
import { ListPage } from '../Screen'

export const Route = createFileRoute('/wool/')({
  component: Page,
})

function Page() {
  return <ListPage kind="wool" />
}
