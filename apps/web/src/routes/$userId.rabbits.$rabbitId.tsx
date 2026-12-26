import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useRegister } from '../Register'
import { Missing } from '../Screen'

export const Route = createFileRoute('/$userId/rabbits/$rabbitId')({
  component: RabbitRoute,
})

function RabbitRoute() {
  const { user } = useRegister()
  const { userId } = Route.useParams()
  return user.id === userId ? <Outlet /> : <Missing kind="rabbits" />
}
