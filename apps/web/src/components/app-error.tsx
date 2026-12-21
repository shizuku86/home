import { useEffect, useState } from 'react'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { reloadForNewBuild } from '#/lib/new-build/reload-for-new-build'
import { isStaleBuildError } from '#/lib/new-build/stale-build-error'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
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
  if (reloading) return <PageLoading label={say('app-error.label')} />
  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
      <h1 className="text-xl font-semibold">
        {stale ? say('app-error.h1') : say('app-error.h1-2')}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {stale ? say('app-error.p') : say('app-error.p-2')}
      </p>
      <Button className="mt-6" type="button" onClick={() => location.reload()}>
        {say('app-error.button')}
      </Button>
    </main>
  )
}
