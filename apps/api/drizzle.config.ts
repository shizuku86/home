import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: [
    './src/db/auth-schema.ts',
    './src/db/keys-schema.ts',
    './src/db/sealed-schema.ts',
    './src/db/control-schema.ts',
    './src/db/push-schema.ts',
    './src/db/consult-schema.ts',
    './src/db/inbox-schema.ts',
    './src/db/assistant-schema.ts',
  ],
  out: './migrations',
  dialect: 'sqlite',
})
