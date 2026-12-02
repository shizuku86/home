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
  ],
  out: './migrations',
  dialect: 'sqlite',
})
