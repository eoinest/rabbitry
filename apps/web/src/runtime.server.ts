// Enforce Start's server-only import boundary for the workspace package.
import { runtime as createRuntime } from '@rabbitry/server/runtime'

export const runtime = (request: Request) => createRuntime(request, process.env, __ADMIN_BUILD__)
