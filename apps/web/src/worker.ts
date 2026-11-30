import server from '@tanstack/react-start/server-entry'
import { createWebHandler } from './server/security'

export default { fetch: createWebHandler((request) => server.fetch(request)) }
