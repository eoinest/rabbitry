import { createFileRoute } from '@tanstack/react-router'
import { runtime } from '../runtime.server'

const handle = ({ request }: { request: Request }) => runtime(request).api(request)

export const Route = createFileRoute('/api/$')({
  server: { handlers: { GET: handle, POST: handle, PUT: handle } },
})
