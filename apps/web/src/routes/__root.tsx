import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

import { AppNavigation } from '../components/app-navigation'
import { SiteFooter } from '../components/site-footer'

import { KeyringProvider } from '../lib/keyring'
import { LibraryCacheProvider } from '../lib/library-cache-provider'
import { SealedLibraryProvider } from '../lib/sealed-library/sealed-library-provider'
import { SealedFoodProvider } from '#/lib/sealed-food-provider'
import { SealedItemsProvider } from '#/lib/sealed-items-provider'
import { SealedMonologueProvider } from '#/lib/monologue/sealed-monologue-provider'
import { SealedCalendarProvider } from '#/lib/calendar/sealed-calendar-provider'
import { SealedQuotesProvider } from '#/lib/quotes/sealed-quotes-provider'
import { currentLanguage } from '#/lib/text/language'
import { SealedSleepProvider } from '../lib/sealed-sleep-provider'

import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      // Added to a phone's home screen, it opens without the browser's bars.
      { name: 'theme-color', content: '#ffffff' },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-title', content: 'home' },
      {
        title: 'shizuku86 home',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: appCss,
      },
      { rel: 'manifest', href: '/manifest.webmanifest' },
      { rel: 'apple-touch-icon', href: '/icon-180.png' },
    ],
  }),
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang={currentLanguage()}>
      <head>
        <HeadContent />
      </head>
      <body>
        <KeyringProvider>
          <SealedSleepProvider>
            <SealedFoodProvider>
              <SealedItemsProvider>
                <SealedMonologueProvider>
                  <SealedQuotesProvider>
                    <SealedCalendarProvider>
                      <SealedLibraryProvider>
                        <LibraryCacheProvider>
                          <AppNavigation>
                            <div className="px-6"></div>
                            {children}
                          </AppNavigation>
                        </LibraryCacheProvider>
                      </SealedLibraryProvider>
                    </SealedCalendarProvider>
                  </SealedQuotesProvider>
                </SealedMonologueProvider>
              </SealedItemsProvider>
            </SealedFoodProvider>
          </SealedSleepProvider>
        </KeyringProvider>
        <SiteFooter />
        <Scripts />
      </body>
    </html>
  )
}
