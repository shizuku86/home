// Account keys for end-to-end encryption (docs/e2ee-design.md stage 2).
// The browser creates and opens everything; the server only stores public
// keys and ciphertext for the signed-in user and refuses malformed or
// out-of-order writes. It cannot read the master password, the recovery
// key, the secrets or the vault.

import { createKeysApp } from './keys/keys-app'
import { routeCreateKeys } from './keys/create-keys'
import { routePasskeyUnlock } from './keys/passkey-unlock'
import { routeReadKeys } from './keys/read-keys'
import { routeReplaceBundle } from './keys/replace-bundle'
import { routeWriteVault } from './keys/write-vault'

export const keysApp = createKeysApp()
routeReadKeys(keysApp)
routeCreateKeys(keysApp)
routeReplaceBundle(keysApp)
routeWriteVault(keysApp)
routePasskeyUnlock(keysApp)
