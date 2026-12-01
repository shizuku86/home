import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: [
    './src/db/auth-schema.ts',
    './src/db/library-schema.ts',
    './src/db/items-schema.ts',
    './src/db/meals-schema.ts',
    './src/db/sleep-schema.ts',
    './src/db/keys-schema.ts',
    './src/db/sealed-schema.ts',
    // The new-release feature is gone, but its tables still hold data until
    // their deletion is approved. Keeping the schema here stops drizzle-kit
    // from generating a migration that drops them.
    './src/db/release-schema.ts',
  ],
  out: './migrations',
  dialect: 'sqlite',
})
