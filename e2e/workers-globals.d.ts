// The E2E backend (support/backend.ts) runs the API's own code, which names
// a few Workers types as globals. Only those are declared here, so the API's
// types reach the tests: loading all of @cloudflare/workers-types would
// clash with the DOM the tests use.
import type * as Workers from '../apps/api/node_modules/@cloudflare/workers-types/index'

declare global {
  type D1Database = Workers.D1Database
  type R2Bucket = Workers.R2Bucket
  type RateLimit = Workers.RateLimit
}
