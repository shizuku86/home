// Personas (顔, docs/accounts-design.md 3章): a user has one or more, and
// other users see personas only. The first has the user's own ID and keys;
// each other one has an ID and keys of its own, so that other users cannot
// tell two personas are one person (3.2, 3.3). The browser makes a
// persona's keys and keeps the secrets in the user's vault; the server
// keeps the public keys.

import { routeCreatePersona } from './personas/create-persona'
import { routeDeletePersona } from './personas/delete-persona'
import { routeListPersonas } from './personas/list-personas'
import { createPersonasApp } from './personas/personas-app'
import { routePutHandle } from './personas/put-handle'
import { routePutVisibility } from './personas/put-visibility'

export const personasApp = createPersonasApp()
routeListPersonas(personasApp)
routeCreatePersona(personasApp)
routePutHandle(personasApp)
routePutVisibility(personasApp)
routeDeletePersona(personasApp)
