import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { SettingCheckbox } from '#/components/setting-checkbox'

/** Whether accepted followers see the sleep records (4.9). */
export function SleepSharing() {
  const { sleepVisibility, setSleepVisibility, canShare } = useSealedLibrary()
  const keyring = useKeyring()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  const isPublic = sleepVisibility === 'public'

  async function toggle() {
    setBusy(true)
    setMessage(undefined)
    try {
      await setSleepVisibility(isPublic ? 'private' : 'public')
      setMessage({
        text: isPublic
          ? '非公開にしました。フォロワーからは見えなくなりました。'
          : '公開しました。',
      })
    } catch {
      setMessage({
        error: true,
        text: isPublic
          ? '非公開にしましたが、フォロワーの画面から消せませんでした。少しあとで自動でやり直します。'
          : '設定を保存できませんでした。',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-1 text-sm">
      <SettingCheckbox
        checked={isPublic}
        description="フォローを許可した人だけが、あなたの睡眠時間と、おやすみ・おはようの時刻（直近100回分）を見られます。運営者を含め、ほかの人には見えません。"
        disabled={busy || !canShare}
        role="switch"
        title="睡眠記録をフォロワーに公開する"
        onChange={() => void toggle()}
      />
      {!canShare &&
        (keyring.status === 'locked' ? (
          <KeyUnlock />
        ) : (
          <p className="text-xs text-muted-foreground">読み込んでいます…</p>
        ))}
      <StatusMessage message={message} size="xs" />
      <Link className="text-xs underline underline-offset-4" to="/people/me">
        フォロワーからの見え方を確認
      </Link>
    </div>
  )
}
