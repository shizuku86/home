import { createFileRoute, redirect } from '@tanstack/react-router'

// The sleep records moved under 健康; links and bookmarks to /sleep still
// open them.
export const Route = createFileRoute('/sleep')({
  beforeLoad: () => {
    throw redirect({ to: '/health/sleep', replace: true })
  },
})
