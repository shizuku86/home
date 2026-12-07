import { useEffect, useState } from 'react'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { reloadForNewBuild } from '#/lib/new-build/reload-for-new-build'
import { isStaleBuildError } from '#/lib/new-build/stale-build-error'

/**
 * What a page shows when it fails: plain Japanese and a way back, never
 * the error's own wording. The error itself goes to the console.
 *
 * A tab opened before a deploy cannot load the old version's split files.
 * The page reloads once into the new version then: what was on it is
 * already gone with the error, so nothing more is lost. A link's preload
 * failing on hover never comes here, so the page in use is never reloaded.
 */
export function AppError({ error }: ErrorComponentProps) {
  const stale = isStaleBuildError(error)
  const [reloading, setReloading] = useState(stale)
  useEffect(() => {
    console.error(error)
    if (stale) setReloading(reloadForNewBuild())
  }, [error, stale])
  if (reloading) return <PageLoading label="新しい版を読み込んでいます…" />
  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
      <h1 className="text-xl font-semibold">
        {stale ? '新しい版になりました' : '表示できませんでした'}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {stale
          ? 'ページを読み込み直すと、続きから使えます。'
          : '通信を確かめて、ページを読み込み直してください。'}
      </p>
      <Button className="mt-6" type="button" onClick={() => location.reload()}>
        読み込み直す
      </Button>
    </main>
  )
}
