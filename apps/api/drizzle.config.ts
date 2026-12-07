import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: [
    './src/db/auth-schema.ts',
    './src/db/keys-schema.ts',
    './src/db/sealed-schema.ts',
  ],
  out: './migrations',
  dialect: 'sqlite',
})
