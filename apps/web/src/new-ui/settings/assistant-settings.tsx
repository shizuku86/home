import { useEffect, useState } from 'react'

import {
  disconnectAssistant,
  fetchAssistant,
} from '#/lib/assistant/assistant-api'
import type { AssistantState } from '#/lib/assistant/assistant-api'
import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import { textOf } from '#/lib/text/text'
import { cn } from '#/lib/utils'
import assistantText from '#/text/assistant.gen'
import { NewButton } from '../new-button'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import { SettingsSection } from './settings-section'

const say = textOf(assistantText)

const steps = ['plugins', 'add', 'url', 'auth', 'create', 'allow'] as const

/**
 * ChatGPT から記録 (docs/food-inbox.md): whether ChatGPT is connected, how
 * to connect it (done from ChatGPT, which opens `/connect/chatgpt`), and
 * ending the connection, asked first.
 */
export function AssistantSettings() {
  const user = authClient.useSession().data?.user.id
  const [state, setState] = useState<AssistantState>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [asking, setAsking] = useState(false)

  useEffect(() => {
    let current = true
    fetchAssistant()
      .then((read) => {
        if (current) setState(read)
      })
      .catch((cause: unknown) => {
        if (current) setError(errorText(cause, say('failed')))
      })
    return () => {
      current = false
    }
  }, [])

  const disconnect = async () => {
    if (!user) return
    setBusy(true)
    setError('')
    try {
      await disconnectAssistant(user)
      setState((now) => now && { ...now, connectedAt: null })
    } catch (cause) {
      setError(errorText(cause, say('failed')))
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }

  return (
    <>
      <SettingsSection title={say('title')} lead={say('lead')}>
        <p role="status" className="mt-3 min-h-6 text-n-body font-bold">
          {!state
            ? ''
            : state.connectedAt === null
              ? say('none')
              : say('since', {
                  date: new Date(state.connectedAt).toLocaleDateString('ja-JP'),
                })}
        </p>
        <NewButton
          look="secondary"
          className="mt-3"
          disabled={!user || busy || !state?.connectedAt}
          onClick={() => setAsking(true)}
        >
          {say('disconnect')}
        </NewButton>
        <p role="alert" className="mt-2 min-h-5 text-n-sm text-n-danger">
          {error}
        </p>
      </SettingsSection>
      <SettingsSection title={say('setup')}>
        <p className="mt-2 text-n-sm text-n-muted">{say('setup-lead')}</p>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-n-sm">
          {steps.map((step) => (
            <li key={step}>
              {say(`step.${step}`)}
              {step === 'url' && (
                <>
                  <input
                    readOnly
                    aria-label={say('url')}
                    value={state?.url ?? ''}
                    className={cn(
                      newFieldLook,
                      'mt-1 w-full font-mono text-n-xs',
                    )}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <NewButton
                    look="secondary"
                    className="mt-2 h-9 px-4 text-n-sm"
                    disabled={!state}
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(state?.url ?? '')
                        .then(() => setCopied(true))
                    }
                  >
                    {say('copy-url')}
                  </NewButton>
                </>
              )}
            </li>
          ))}
        </ol>
        <p role="status" className="mt-3 min-h-5 text-n-sm text-n-muted">
          {copied ? say('copied-url') : ''}
        </p>
      </SettingsSection>
      <SettingsSection title={say('use')}>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-n-sm">
          <li>{say('use.meal')}</li>
          <li>{say('use.which')}</li>
          <li>{say('use.dish')}</li>
          <li>{say('use.food')}</li>
          <li>{say('use.search')}</li>
          <li>{say('use.when')}</li>
          <li>{say('use.refresh')}</li>
        </ul>
      </SettingsSection>
      {asking && (
        <NewDialog
          title={say('disconnect-title')}
          description={say('disconnect-body')}
          closable={!busy}
          onClose={() => setAsking(false)}
          footer={
            <NewButton
              disabled={busy}
              className="h-9 px-4 text-n-sm"
              onClick={() => void disconnect()}
            >
              {say('disconnect-confirm')}
            </NewButton>
          }
        />
      )}
    </>
  )
}
