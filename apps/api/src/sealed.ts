// Audiences and encrypted items (docs/e2ee-design.md 4.4, 4.5, 5.1, 8.5).
//
// Browsers create, sign and encrypt everything; this API stores it and
// enforces access control as defence in depth: only the owner writes, and
// items and indexes go only to the owner and to members holding a key of
// that epoch. Writes name the version they replace, and an item changes
// only together with its audience's index (one batch, see write_guard).

import { routeAudienceContent } from './sealed/audience-content'
import { routeAudienceGrants } from './sealed/audience-grants'
import { routeAudienceList } from './sealed/audience-list'
import { routeAudienceWrites } from './sealed/audience-writes'
import { routeItemWrites } from './sealed/item-routes'
import { createSealedApp } from './sealed/sealed-app'

export const audiencesApp = createSealedApp()
routeAudienceList(audiencesApp)
routeAudienceWrites(audiencesApp)
routeAudienceGrants(audiencesApp)
routeAudienceContent(audiencesApp)

export const sealedItemsApp = createSealedApp()
routeItemWrites(sealedItemsApp)
