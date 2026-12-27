// Asking an AI about one's own records (相談, docs/consult.md). The browser
// opens the records and sends only what the user chose; this passes it to
// the AI service chosen and the answer back, keeping and logging neither.

import { createConsultApp } from './consult/consult-app'
import { routeAsk } from './consult/ask'
import { routeReadConsult } from './consult/read-consult'

export const consultApp = createConsultApp()
routeReadConsult(consultApp)
routeAsk(consultApp)
