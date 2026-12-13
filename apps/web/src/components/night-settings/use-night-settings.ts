import { useEffect, useState } from 'react'

import type { Notice } from '#/components/status-message'
import { appBridge } from '#/lib/app-bridge'
import { defaultNightSettings } from '#/lib/night-settings/night-settings'
import type { NightSettings } from '#/lib/night-settings/night-settings'
import { handNightSettings } from '#/lib/night-settings/night-settings-to-app'
import { takenText } from '#/lib/night-settings/taken-text'
import { sleepRoute } from '#/lib/sleep/sleep-route'

/** The app's words when it refused, or a general one. */
function appText(cause: unknown) {
  return typeof cause === 'string'
    ? cause
    : 'このPCのアプリに伝えられませんでした。'
}

/** In the Windows app: hands the settings over and says when they apply. */
async function onThisPcNotice(): Promise<Notice | undefined> {
  const bridge = appBridge()
  if (!bridge) return undefined
  try {
    const text = takenText(await handNightSettings(bridge))
    return text ? { text } : undefined
  } catch (cause) {
    return { error: true, text: appText(cause) }
  }
}

/**
 * The night settings saved in the sleep records (the defaults until
 * saved), `save`, and in the Windows app, when this PC takes them.
 */
export function useNightSettings() {
  const [settings, setSettings] = useState<NightSettings>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  const [onThisPc, setOnThisPc] = useState<Notice>()

  useEffect(() => {
    let current = true
    sleepRoute
      .open()
      .then((engine) => engine.nightSettings.get())
      .then((saved) => {
        if (!current) return
        setSettings(saved ?? defaultNightSettings)
        if (saved)
          void onThisPcNotice().then((notice) => {
            if (current) setOnThisPc(notice)
          })
      })
      .catch(() => {
        if (current)
          setMessage({
            error: true,
            text: '夜の設定を読み込めませんでした。ページを再読み込みしてください。',
          })
      })
    return () => {
      current = false
    }
  }, [])

  async function save(next: NightSettings) {
    setBusy(true)
    setMessage(undefined)
    try {
      const engine = await sleepRoute.open()
      await engine.nightSettings.put(next)
      setSettings(next)
      setMessage({ text: '保存しました。' })
    } catch {
      setMessage({
        error: true,
        text: '保存に失敗しました。もう一度お試しください。',
      })
      return
    } finally {
      setBusy(false)
    }
    setOnThisPc(await onThisPcNotice())
  }

  return { settings, busy, message, onThisPc, save }
}
