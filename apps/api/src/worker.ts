import type { ApiBindings } from './bindings'
import { sendEveningPush } from './control/evening-push'
import app from './index'

// What Cloudflare runs: the API, and the evening's two hours
// (wrangler.jsonc, `crons`; docs/evening.md).
export default {
  fetch: app.fetch,
  scheduled: (event, env) => sendEveningPush(env, event.scheduledTime),
} satisfies ExportedHandler<ApiBindings>
