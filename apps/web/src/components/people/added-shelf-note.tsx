import { Link } from '@tanstack/react-router'

import { Button } from '#/components/ui/button'

/** For an added account: which books its followers see. */
export function AddedShelfNote() {
  return (
    <section className="mt-8 rounded-lg border p-4">
      <h2 className="font-medium">このアカウントの本棚</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        このアカウントのフォロワーに見えるのは、本の詳細でこのアカウントを選んだ本だけです。新しく登録した本は見えません。睡眠の記録は、睡眠の設定でこのアカウントを選んだときだけ見えます。
      </p>
      <Button className="mt-3" size="sm" variant="ghost" asChild>
        <Link to="/settings/shelf">本棚の見せ方</Link>
      </Button>
    </section>
  )
}
