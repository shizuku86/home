import { Link } from '@tanstack/react-router'

import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/** A page that needs a signed-in user, shown to one who is not. */
export function SignInRequired() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-2xl font-semibold">{say('sign-in-required.h1')}</h1>
      <Button className="mt-6" asChild>
        <Link to="/login">{say('sign-in-required.link')}</Link>
      </Button>
    </main>
  )
}
