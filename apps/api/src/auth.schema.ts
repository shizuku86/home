import { passkey } from '@better-auth/passkey'
import { betterAuth } from 'better-auth/minimal'

// This database-free instance is loaded only by the Better Auth CLI when it
// generates the Drizzle schema. Runtime configuration lives in auth.ts.
export const auth = betterAuth({
  emailAndPassword: {
    enabled: true,
  },
  plugins: [
    passkey({
      origin: 'http://localhost:3000',
      rpID: 'localhost',
      rpName: 'shizuku86 home',
    }),
  ],
})
