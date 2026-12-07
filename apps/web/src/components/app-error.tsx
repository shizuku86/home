import { useEffect } from 'react'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { Button } from '#/components/ui/button'
import { isStaleBuildError } from '#/lib/new-build/stale-build-error'

/**
 * What a page shows when it fails: plain Japanese and a way back, never
 * the error's own wording. The error itself goes to the console.
 */
export function AppError({ error }: ErrorComponentProps) {
  useEffect(() => {
    console.error(error)
  }, [error])
  const stale = isStaleBuildError(error)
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
