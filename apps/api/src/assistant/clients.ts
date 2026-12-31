import type { AuthBindings } from '../auth'
import { apiOrigin } from '../api-origin'
import { trustedOrigins } from '../origins'

// Who may connect, and to what (docs/food-inbox.md). ChatGPT alone, known
// here beforehand: no app registers itself, and no client document is
// fetched. https://developers.openai.com/plugins/build/auth

/** The one thing a connection may do: put foods and meals in the inbox. */
export const scope = 'food:write'

/**
 * Whether a client and the address it is answered at are ChatGPT's: the
 * stable pair, or the pair of one connection. Both are on chatgpt.com, so
 * an answer is never sent to anyone else.
 */
export function isChatGpt(clientId: string, redirectUri: string) {
  if (
    clientId === 'https://chatgpt.com/oauth/client.json' &&
    redirectUri === 'https://chatgpt.com/connector_platform_oauth_redirect'
  )
    return true
  const id = /^https:\/\/chatgpt\.com\/oauth\/([\w-]+)\/client\.json$/.exec(
    clientId,
  )?.[1]
  return !!id && redirectUri === `https://chatgpt.com/connector/oauth/${id}`
}

type Env = Partial<
  Pick<AuthBindings, 'API_ORIGIN' | 'ENVIRONMENT' | 'WEB_ORIGIN'>
>

/** The names in the OAuth documents: compared character by character. */
export const issuerOf = (env: Env) => apiOrigin(env)
export const mcpUrlOf = (env: Env) => `${apiOrigin(env)}/api/v1/mcp`
export const consentUrlOf = (env: Env) =>
  `${trustedOrigins(env)[0]}/connect/chatgpt`
export const resourceMetadataOf = (env: Env) =>
  `${apiOrigin(env)}/.well-known/oauth-protected-resource/api/v1/mcp`
