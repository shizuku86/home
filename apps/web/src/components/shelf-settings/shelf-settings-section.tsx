import { useState } from 'react'

import { SettingCheckbox } from '#/components/setting-checkbox'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { errorText } from '#/lib/error-text'
import type { Persona } from '#/lib/personas/persona'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import type { ShelfSettings } from '#/lib/shelf/shelf-settings'
import { ShelfViewChoice } from './shelf-view-choice'

/** How one account shows its shelf, each change saved at once. */
export function ShelfSettingsSection({ persona }: { persona: Persona }) {
  const { shelfSettings, setShelfSettings } = useSealedLibrary()
  const settings = shelfSettings(persona.id)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  const headingId = `shelf-settings-${persona.id}`

  async function save(next: ShelfSettings) {
    setBusy(true)
    setMessage(undefined)
    try {
      await setShelfSettings(persona.id, next)
      setMessage({ text: '保存しました。' })
    } catch (cause) {
      setMessage({ error: true, text: errorText(cause) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border p-5">
      <h2 className="text-lg font-semibold" id={headingId}>
        {persona.name}
        <span className="ml-2 text-sm font-normal text-muted-foreground">
          @{persona.handle}
        </span>
      </h2>
      <div className="mt-4 grid gap-6">
        <SettingCheckbox
          checked={settings.ratedOnly}
          description="評価をつけていない本と雑誌は、フォロワーにも公開ページにも見えなくなります。"
          disabled={busy}
          role="switch"
          title="評価した本だけ見せる"
          onChange={(ratedOnly) => void save({ ...settings, ratedOnly })}
        />
        <ShelfViewChoice
          disabled={busy}
          label="本"
          value={settings.view.books}
          onChange={(books) =>
            void save({ ...settings, view: { ...settings.view, books } })
          }
        />
        <ShelfViewChoice
          disabled={busy}
          label="雑誌"
          value={settings.view.magazines}
          onChange={(magazines) =>
            void save({ ...settings, view: { ...settings.view, magazines } })
          }
        />
      </div>
      <div className="mt-3">
        <StatusMessage message={message} size="xs" />
      </div>
    </section>
  )
}
