import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { portfolioOrigin } from '#/lib/personas/persona'
import type { Persona } from '#/lib/personas/persona'
import { useAccountAction } from './use-account-action'

type Audience = 'followers' | 'anyone'

/**
 * Who sees the account's page (docs/accounts-design.md 4, A3): accepted
 * followers only, or anyone at portfolio.shizuku86.com/@handle.
 */
export function PublicDialog({
  persona,
  onClose,
  onSave,
}: {
  persona: Persona | undefined
  onClose: () => void
  onSave: (persona: Persona, shown: boolean) => Promise<void>
}) {
  const [audience, setAudience] = useState<Audience>('followers')
  const [shownFor, setShownFor] = useState<string>()
  // Starts from the account's current choice each time it opens.
  if (persona && shownFor !== persona.id) {
    setShownFor(persona.id)
    setAudience(persona.public ? 'anyone' : 'followers')
  }
  const close = () => {
    setShownFor(undefined)
    action.reset()
    onClose()
  }
  const action = useAccountAction(close)
  const changed = persona && (audience === 'anyone') !== persona.public
  return (
    <Dialog
      open={persona !== undefined}
      title={`${persona?.name ?? ''} の公開の設定`}
      onClose={() => {
        if (!action.busy) close()
      }}
      footer={
        <Button
          disabled={action.busy || !changed}
          onClick={() => {
            if (persona)
              void action.run(() => onSave(persona, audience === 'anyone'))
          }}
        >
          {action.busy ? '保存中…' : '保存する'}
        </Button>
      }
    >
      <SegmentedControl
        disabled={action.busy}
        label="見せる相手"
        options={[
          { value: 'followers', label: '承認したフォロワーだけ' },
          { value: 'anyone', label: '誰でも' },
        ]}
        value={audience}
        onChange={setAudience}
      />
      <div className="mt-3 grid gap-2 text-sm leading-6">
        <p>
          「誰でも」にすると、ログインしていない人も{' '}
          <span className="break-all">
            {portfolioOrigin}/@{persona?.handle}
          </span>{' '}
          で見られます。
        </p>
        <p>
          見えるのは、プロフィール（表示名・自己紹介・アイコン）と、
          {persona?.first
            ? '「公開」にした本'
            : '本の詳細でこのアカウントを選んだ本'}
          （タイトル・著者・評価など、フォロワーに見せるのと同じ項目）だけです。睡眠の記録は見えません。検索エンジンには載せないよう指定します。
        </p>
        <p className="text-muted-foreground">
          公開しているあいだ、この本棚は運営者を含め誰でも読めます。公開をやめると、すぐにサーバーから消します。ただし、それまでにほかの人が保存したものは消せません。
        </p>
      </div>
      {action.error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {action.error}
        </p>
      )}
    </Dialog>
  )
}
