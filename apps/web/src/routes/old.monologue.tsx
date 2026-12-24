import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'

import { Loading } from '#/components/loading'
import { PostCard } from '#/components/monologue/post-card'
import { PostComposer } from '#/components/monologue/post-composer'
import { useMonologue } from '#/components/monologue/use-monologue'
import { RecordMessages } from '#/components/records/record-messages'
import { SpaceGate } from '#/components/space-gate'
import { Button } from '#/components/ui/button'
import { monologueRoute } from '#/lib/monologue/monologue-route'
import commonText from '#/text/common.gen'
import monologueText from '#/text/monologue.gen'
import { textOf } from '#/lib/text/text'

const say = textOf(monologueText)
const common = textOf(commonText)

export const Route = createFileRoute('/old/monologue')({
  component: GatedMonologue,
})

/** Posts shown at once; more on request. */
const shownAtOnce = 30

function GatedMonologue() {
  return (
    <SpaceGate
      route={monologueRoute}
      title={say('title')}
      opening={say('opening')}
    >
      <Monologue />
    </SpaceGate>
  )
}

function Monologue() {
  const monologue = useMonologue()
  const { posts, busy } = monologue
  const [shown, setShown] = useState(shownAtOnce)
  return (
    <main className="mx-auto max-w-2xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">{say('title')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{say('lead')}</p>
      <section
        aria-label={say('compose.section')}
        className="mt-6 rounded-2xl border p-5"
      >
        {posts ? (
          <PostComposer
            busy={busy}
            onSend={(work) =>
              monologue.change(work, {
                failed: say('compose.failed'),
              })
            }
          />
        ) : (
          <Loading />
        )}
      </section>
      <RecordMessages error={monologue.error} notice={monologue.notice} />
      <section className="mt-8" aria-label={say('list.title')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{say('list.title')}</h2>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void monologue.reload()}
          >
            {common('list.reload')}
          </Button>
        </div>
        {!posts ? (
          <Loading className="mt-4" />
        ) : !posts.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            {say('list.empty')}
          </p>
        ) : (
          <>
            <ul className="mt-4 divide-y rounded-2xl border">
              {posts.slice(0, shown).map((post) => (
                <li key={post.id}>
                  <PostCard
                    busy={busy}
                    post={post}
                    onChange={monologue.change}
                  />
                </li>
              ))}
            </ul>
            {posts.length > shown && (
              <Button
                className="mt-4"
                variant="outline"
                onClick={() => setShown((n) => n + shownAtOnce)}
              >
                {common('list.more', { count: shownAtOnce })}
              </Button>
            )}
          </>
        )}
      </section>
    </main>
  )
}
