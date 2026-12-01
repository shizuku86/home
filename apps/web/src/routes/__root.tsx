import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

import { AppNavigation } from '../components/app-navigation'
import { SiteFooter } from '../components/site-footer'

import { apiOrigin } from '../lib/auth-client'
import { KeyringProvider } from '../lib/keyring'
import { LibraryCacheProvider } from '../lib/library-cache-provider'

import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'shizuku86 home',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      // The sign-in check and the book list come from the API: open the
      // connection while the page's scripts are still loading.
      {
        rel: 'preconnect',
        href: apiOrigin,
        crossOrigin: 'use-credentials',
      },
    ],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <HeadContent />
      </head>
      <body>
        <LibraryCacheProvider>
          <KeyringProvider>
            <AppNavigation>{children}</AppNavigation>
          </KeyringProvider>
        </LibraryCacheProvider>
        <SiteFooter />
        <Scripts />
      </body>
    </html>
  )
}
