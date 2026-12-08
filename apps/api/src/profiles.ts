// Profiles (docs/e2ee-design.md 4.10): the display name, a short
// self-introduction and an icon, shown to every signed-in user (the
// accounts are few and invited). Not encrypted, as the name never was.
// Each is a persona's (docs/accounts-design.md); `/me` is the persona the
// `X-Persona` header names, one of the user's own, or else the first one,
// which has the user's own ID.

import { routeDeleteIcon } from './profiles/delete-icon'
import { createProfilesApp } from './profiles/profiles-app'
import { routePutIcon } from './profiles/put-icon'
import { routePutProfile } from './profiles/put-profile'
import { routeReadIcon } from './profiles/read-icon'
import { routeReadProfile } from './profiles/read-profile'

export const profilesApp = createProfilesApp()
routeReadProfile(profilesApp)
routePutProfile(profilesApp)
routePutIcon(profilesApp)
routeDeleteIcon(profilesApp)
routeReadIcon(profilesApp)
