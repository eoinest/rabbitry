import { config } from 'dotenv'
import { createServer } from 'node:http'
import { developmentApp, runtime } from './runtime.js'

config({ path: new URL('../../../.env', import.meta.url), quiet: true })
const { store } = await import('@rabbitry/db')
const production = process.env.NODE_ENV === 'production'
const app = production ? runtime(store, true) : developmentApp(store)
const port = Number(process.env.PORT || 4100)
createServer(app).listen(port, production ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('Rabbitry listening on port', port)
})
