import { zapAuthEnvironment } from './zap-auth-environment.mjs'
import { appendFile } from 'node:fs/promises'

const apiOrigin = requireEnv('STAGING_API_ORIGIN')
const webOrigin = requireEnv('STAGING_WEB_ORIGIN')
const email = requireEnv('STAGING_AUTH_ALLOWED_EMAIL')
const password = requireEnv('STAGING_AUTH_PASSWORD')
const shouldSeed = process.env.SEED_STAGING === 'true'

if (shouldSeed) {
  await request('/api/auth/sign-up/email', {
    name: 'Staging Security Test',
    email,
    password,
  })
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
