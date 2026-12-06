import { Link } from '@tanstack/react-router'

import { Button } from '#/components/ui/button'

/** A page that needs a signed-in user, shown to one who is not. */
export function SignInRequired() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-2xl font-semibold">ログインが必要です</h1>
      <Button className="mt-6" asChild>
        <Link to="/login">ログインへ</Link>
      </Button>
    </main>
  )
}
