import { zapAuthEnvironment } from './zap-auth-environment.mjs'
import { appendFile } from 'node:fs/promises'

const apiOrigin = requireEnv('STAGING_API_ORIGIN')
const webOrigin = requireEnv('STAGING_WEB_ORIGIN')
const email = requireEnv('STAGING_AUTH_ALLOWED_EMAIL')
const password = requireEnv('STAGING_AUTH_PASSWORD')
const shouldSeed = process.env.SEED_STAGING === 'true'

if (shouldSeed) {
  await signUpWhenDeployed()
}

/**
 * The signup-enabled API was just deployed, but for a few seconds the edge
 * can still answer with the previous, signup-locked version. Retry only that
 * answer, for up to a minute; any other failure stops at once.
 */
async function signUpWhenDeployed() {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${apiOrigin}/api/auth/sign-up/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: webOrigin },
      body: JSON.stringify({ name: 'Staging Security Test', email, password }),
    })
    if (response.ok) return
    const text = await response.text()
    const stillLocked =
      response.status === 400 &&
      text.includes('EMAIL_PASSWORD_SIGN_UP_DISABLED')
    if (!stillLocked || attempt >= 12)
      throw new Error(
        `/api/auth/sign-up/email failed (${response.status}): ${text}`,
      )
    console.log(
      `Signup still locked (attempt ${attempt}); waiting for the new version`,
    )
    await new Promise((resolve) => setTimeout(resolve, 5000))
  }
}

const signIn = await request('/api/auth/sign-in/email', { email, password })
const cookies = signIn.headers
  .getSetCookie()
  .map((value) => value.split(';', 1)[0])
  .join('; ')
if (!cookies)
  throw new Error('The staging sign-in response did not set a cookie')
console.log(`::add-mask::${cookies}`)

if (shouldSeed) {
  const response = await fetch(`${apiOrigin}/api/v1/items`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookies,
      Origin: webOrigin,
    },
    body: JSON.stringify({
      name: 'Staging security test item',
      category: 'security-test',
      notes: 'Disposable data recreated before security testing',
    }),
  })
  if (response.status !== 201) {
    throw new Error(
      `Unable to seed the staging item (${response.status}): ${await response.text()}`,
    )
  }
}

if (process.env.GITHUB_ENV) {
  await appendFile(process.env.GITHUB_ENV, zapAuthEnvironment(cookies))
}

async function request(path, body) {
  const response = await fetch(`${apiOrigin}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: webOrigin },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(
      `${path} failed (${response.status}): ${await response.text()}`,
    )
  }
  return response
}

function requireEnv(name) {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is required`)
  return value
}
