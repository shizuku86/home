import { createFileRoute, redirect } from '@tanstack/react-router'

// The new UI was tried under /new before it took the site's root
// (docs/new-ui.md): links and bookmarks to /new/… still open the page.
export const Route = createFileRoute('/new/$')({
  beforeLoad: ({ params, location }) => {
    throw redirect({
      href: `/${params._splat ?? ''}${location.searchStr}${location.hash ? `#${location.hash}` : ''}`,
      replace: true,
    })
  },
})
