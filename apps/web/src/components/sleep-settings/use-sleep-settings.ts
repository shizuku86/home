import { useEffect, useState } from 'react'
import { errorText } from '#/lib/error-text'
import type { Notice } from '#/components/status-message'
import { loadSleepSettings } from '#/lib/sleep/sleep-settings'
import { saveSleepSettings } from '#/lib/sleep/sleep-today'
import type { SleepSettings } from '#/lib/sleep/sleep-types'

import { textOf } from '#/lib/text/text'
import sleepSettingsText from '#/text/sleep-settings.gen'

const say = textOf(sleepSettingsText)
/**
 * `user`'s sleep settings, read once, and `save`, which shows the change at
 * once and puts it back if it cannot be saved.
 */
export function useSleepSettings(user: string) {
  const [settings, setSettings] = useState<SleepSettings>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()

  useEffect(() => {
    let current = true
    loadSleepSettings()
      .then((loaded) => {
        if (current) setSettings(loaded)
      })
      .catch((cause: unknown) => {
        if (current)
          setMessage({
            error: true,
            text: errorText(cause),
          })
      })
    return () => {
      current = false
    }
  }, [])

  async function save(next: SleepSettings) {
    const before = settings
    setSettings(next)
    setBusy(true)
    setMessage(undefined)
    try {
      await saveSleepSettings(user, next)
      setMessage({ text: say('use-sleep-settings.text') })
    } catch (cause) {
      setSettings(before)
      setMessage({
        error: true,
        text: errorText(cause),
      })
    } finally {
      setBusy(false)
    }
  }

  return { settings, busy, message, save }
}
