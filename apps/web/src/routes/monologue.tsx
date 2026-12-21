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

export const Route = createFileRoute('/monologue')({
  component: GatedMonologue,
})

/** Posts shown at once; more on request. */
const shownAtOnce = 30

function GatedMonologue() {
  return (
    <SpaceGate
      route={monologueRoute}
      title="ひとりごと"
      opening="投稿を開いています…"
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
      <h1 className="text-3xl font-semibold">ひとりごと</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        自分だけが見られる投稿です。ほかの人には見えません。
      </p>
      <section aria-label="投稿する" className="mt-6 rounded-2xl border p-5">
        {posts ? (
          <PostComposer
            busy={busy}
            onSend={(work) =>
              monologue.change(work, {
                failed: '投稿できませんでした。もう一度お試しください。',
              })
            }
          />
        ) : (
          <Loading />
        )}
      </section>
      <RecordMessages error={monologue.error} notice={monologue.notice} />
      <section className="mt-8" aria-label="これまでの投稿">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">これまでの投稿</h2>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void monologue.reload()}
          >
            一覧を更新
          </Button>
        </div>
        {!posts ? (
          <Loading className="mt-4" />
        ) : !posts.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            まだ投稿はありません。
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
                さらに{shownAtOnce}件を表示
              </Button>
            )}
          </>
        )}
      </section>
    </main>
  )
}
