import { createFileRoute, Link } from '@tanstack/react-router'
import { BookOpen, Package, Settings } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'

import { textOf } from '#/lib/text/text'
import homeText from '#/text/home.gen'

const say = textOf(homeText)
export const Route = createFileRoute('/old/')({ component: Home })

function Home() {
  const session = authClient.useSession()
  return (
    <main className="mx-auto flex max-w-3xl flex-1 items-center px-6 py-16">
      <section>
        <p className="text-sm font-medium text-muted-foreground">
          home.shizuku86.com
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          {say('index.h1')}
        </h1>
        <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
          {say('index.p')}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {!session.isPending &&
            (session.data ? (
              <>
                <Button asChild>
                  <Link to="/old/library">
                    <BookOpen /> {say('index.link')}
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/old/items">
                    <Package /> {say('index.link-2')}
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/old/settings">
                    <Settings /> {say('index.link-3')}
                  </Link>
                </Button>
              </>
            ) : (
              <Button asChild>
                <Link to="/login">{say('index.link-4')}</Link>
              </Button>
            ))}
        </div>
      </section>
    </main>
  )
}
