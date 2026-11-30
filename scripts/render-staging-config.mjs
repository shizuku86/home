import { readFile, writeFile } from 'node:fs/promises'

const [source, destination] = process.argv.slice(2)
const databaseId = process.env.STAGING_D1_DATABASE_ID
const signUpEnabled = process.env.STAGING_AUTH_SIGN_UP_ENABLED ?? 'false'

if (!source || !destination || !databaseId) {
  throw new Error(
    'Usage: STAGING_D1_DATABASE_ID=<uuid> node scripts/render-staging-config.mjs <source> <destination>',
  )
}

const config = await readFile(source, 'utf8')
if (
  !config.includes('__STAGING_D1_DATABASE_ID__') ||
  !config.includes('__STAGING_SIGN_UP_ENABLED__')
) {
  throw new Error('A staging configuration placeholder is missing')
}

await writeFile(
  destination,
  config
    .replaceAll('__STAGING_D1_DATABASE_ID__', databaseId)
    .replaceAll('__STAGING_SIGN_UP_ENABLED__', signUpEnabled),
)
