import { Link } from '@tanstack/react-router'

import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
/** For an added account: which books its followers see. */
export function AddedShelfNote() {
  return (
    <section className="mt-8 rounded-lg border p-4">
      <h2 className="font-medium">{say('added-shelf-note.h2')}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {say('added-shelf-note.p')}
      </p>
      <Button className="mt-3" size="sm" variant="ghost" asChild>
        <Link to="/old/settings/shelf">{say('added-shelf-note.link')}</Link>
      </Button>
    </section>
  )
}
