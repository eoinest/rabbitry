import { createFileRoute } from '@tanstack/react-router'
import { validateRabbitPath } from '../paths'
import { useRegister } from '../Register'
import { EditPage, Missing } from '../Screen'

export const Route = createFileRoute('/$userId/rabbits/$rabbitId/edit')({
  loader: ({ params }) => validateRabbitPath(params),
  component: Page,
})

function Page() {
  const { user } = useRegister()
  const { userId, rabbitId } = Route.useParams()
  if (user.id !== userId) return <Missing kind="rabbits" />
  return <EditPage kind="rabbits" id={rabbitId} />
}
