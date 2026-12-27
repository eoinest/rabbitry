import { createFileRoute } from '@tanstack/react-router'
import { recordId } from '../paths'
import { useRegister } from '../Register'
import { EditPage, Missing } from '../Screen'

export const Route = createFileRoute('/$userId/breeders/$id/edit')({
  component: Page,
})

function Page() {
  const { user } = useRegister()
  const { userId, id } = Route.useParams()
  if (user.id !== userId) return <Missing kind="breeders" />
  return <EditPage kind="breeders" id={recordId(id)} />
}
