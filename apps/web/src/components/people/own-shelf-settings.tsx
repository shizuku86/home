import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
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
      setError(say('own-shelf-settings.set-error'))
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
        {say('own-shelf-settings.h2')}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {say('own-shelf-settings.p')}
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
        {say('own-shelf-settings.label')}
      </label>
      <FormAlert className="mt-1" message={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <Link to="/old/people/me">{say('own-shelf-settings.link')}</Link>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link to="/old/settings/shelf">{say('added-shelf-note.link')}</Link>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link to="/old/settings/profile">
            {say('own-shelf-settings.link-2')}
          </Link>
        </Button>
      </div>
    </section>
  )
}
