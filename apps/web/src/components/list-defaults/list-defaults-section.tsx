import { useState } from 'react'

import { ViewControls } from '#/components/book-list/view-controls'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { errorText } from '#/lib/error-text'
import type { ListKind } from '../../../../shared/list-view'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'

import { textOf } from '#/lib/text/text'
import listDefaultsText from '#/text/list-defaults.gen'

const say = textOf(listDefaultsText)
/** The defaults of one list, each saved as soon as it changes. */
export function ListDefaultsSection({
  kind,
  title,
  note,
}: {
  kind: ListKind
  title: string
  note?: string
}) {
  const { defaults, save } = useListDefaults(kind)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  const headingId = `list-defaults-${kind}`

  async function change(patch: Partial<typeof defaults>) {
    setBusy(true)
    setMessage(undefined)
    try {
      await save({ ...defaults, ...patch })
      setMessage({ text: say('list-defaults-section.text') })
    } catch (cause) {
      setMessage({ error: true, text: errorText(cause) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border p-5">
      <h2 className="text-lg font-semibold" id={headingId}>
        {title}
      </h2>
      {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
      <div
        aria-labelledby={headingId}
        className="mt-4 grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-3"
        role="group"
      >
        <ViewControls
          disabled={busy}
          value={defaults}
          onChange={(patch) => void change(patch)}
        />
      </div>
      <div className="mt-3">
        <StatusMessage message={message} size="xs" />
      </div>
    </section>
  )
}
