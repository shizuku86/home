import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'

/** What followers see of the owner's books, and the default for new ones. */
export function OwnShelfSettings() {
  const { defaultVisibility, setDefaultVisibility } = useSealedLibrary()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const isPublic = defaultVisibility === 'public'

  async function toggle() {
    setBusy(true)
    setError(undefined)
    try {
      await setDefaultVisibility(isPublic ? 'private' : 'public')
    } catch {
      setError('設定を保存できませんでした。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="own-shelf-heading"
      className="mt-8 rounded-lg border p-4"
    >
      <h2 id="own-shelf-heading" className="font-medium">
        あなたの本棚
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        フォロワーに見えるのは、公開にした本だけです。本の詳細やまとめて設定で切り替えられます。
      </p>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          className="size-4"
          checked={isPublic}
          disabled={busy}
          onChange={() => void toggle()}
        />
        新しく登録する本を公開にする
      </label>
      {error && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <Link to="/people/me">フォロワーからの見え方を確認</Link>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link to="/settings/shelf">本棚の見せ方</Link>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link to="/settings/profile">プロフィールを編集</Link>
        </Button>
      </div>
    </section>
  )
}
