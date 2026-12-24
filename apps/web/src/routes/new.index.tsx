import { createFileRoute, redirect } from '@tanstack/react-router'

// /new, where the new UI was tried, is now the site's root.
export const Route = createFileRoute('/new/')({
  beforeLoad: () => {
    throw redirect({ to: '/', replace: true })
  },
})
