// Use the same Express routes as local development, with static files served by Vercel.
import { runtime } from '../apps/server/src/runtime.js'
import { store } from '../packages/db/src/index.js'

export default runtime(store, false)
