import { useEffect, useState } from 'react'

import { cn } from '#/lib/utils'

import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import {
  dropInboxToken,
  fetchInboxToken,
  inboxSchemaUrl,
  makeInboxToken,
} from '#/lib/food/inbox-token-api'
import { NewButton } from '../new-button'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

type Confirm = 'make' | 'drop'

/**
 * ChatGPT から追加 (docs/food-inbox.md): the write-only key a GPT puts
 * meals and いつもの食べ物 in with, and how to set the GPT up. The key is shown
 * once, when made; making a new one stops the one before. Each button
 * does its own thing: 新しい合言葉を作る and 使えなくする, both asking
 * first when a key in use would stop working.
 */
export function AssistantSettings() {
  const user = authClient.useSession().data?.user.id
  // undefined: not read yet; null: none.
  const [createdAt, setCreatedAt] = useState<number | null>()
  const [token, setToken] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [confirm, setConfirm] = useState<Confirm>()

  useEffect(() => {
    let current = true
    fetchInboxToken()
      .then((at) => {
        if (current) setCreatedAt(at)
      })
      .catch((caught: unknown) => {
        if (current) setError(errorText(caught, say('assistant.failed')))
      })
    return () => {
      current = false
    }
  }, [])

  const make = async () => {
    if (!user) return
    setBusy(true)
    setError('')
    setCopied('')
    try {
      const made = await makeInboxToken(user)
      setToken(made.token)
      setCreatedAt(made.createdAt)
    } catch (caught) {
      setError(errorText(caught, say('assistant.failed')))
    } finally {
      setBusy(false)
      setConfirm(undefined)
    }
  }
  const drop = async () => {
    if (!user) return
    setBusy(true)
    setError('')
    try {
      await dropInboxToken(user)
      setToken(undefined)
      setCreatedAt(null)
      setCopied('')
    } catch (caught) {
      setError(errorText(caught, say('assistant.failed')))
    } finally {
      setBusy(false)
      setConfirm(undefined)
    }
  }
  const copy = (text: string, done: string) => {
    void navigator.clipboard.writeText(text).then(() => setCopied(done))
  }

  return (
    <>
      <SettingsSection title={say('assistant')} lead={say('assistant.lead')}>
        <p role="status" className="mt-3 min-h-6 text-n-body font-bold">
          {createdAt === undefined
            ? ''
            : createdAt === null
              ? say('assistant.none')
              : say('assistant.since', {
                  date: new Date(createdAt).toLocaleDateString('ja-JP'),
                })}
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <NewButton
            disabled={!user || busy || createdAt === undefined}
            onClick={() => {
              if (createdAt) setConfirm('make')
              else void make()
            }}
          >
            {say('assistant.make')}
          </NewButton>
          <NewButton
            look="secondary"
            disabled={!user || busy || !createdAt}
            onClick={() => setConfirm('drop')}
          >
            {say('assistant.drop')}
          </NewButton>
        </div>
        {token && (
          <div className="mt-4">
            <label className="block text-n-sm font-bold">
              {say('assistant.token')}
              <input
                readOnly
                value={token}
                className={cn(newFieldLook, 'w-full mt-1 font-mono text-n-sm')}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <p className="mt-1 text-n-xs text-n-muted">
              {say('assistant.token-once')}
            </p>
            <NewButton
              look="secondary"
              className="mt-2 h-9 px-4 text-n-sm"
              onClick={() => copy(token, say('assistant.copied-token'))}
            >
              {say('assistant.copy-token')}
            </NewButton>
          </div>
        )}
        <p role="alert" className="mt-2 min-h-5 text-n-sm text-n-danger">
          {error}
        </p>
      </SettingsSection>
      <SettingsSection title={say('assistant.setup')}>
        <ol className="mt-2 list-decimal space-y-3 pl-5 text-n-sm">
          <li>{say('assistant.step-gpt')}</li>
          <li>
            {say('assistant.step-import')}
            <input
              readOnly
              aria-label={say('assistant.schema')}
              value={inboxSchemaUrl()}
              className={cn(newFieldLook, 'w-full mt-1 font-mono text-n-xs')}
              onFocus={(event) => event.currentTarget.select()}
            />
            <NewButton
              look="secondary"
              className="mt-2 h-9 px-4 text-n-sm"
              onClick={() =>
                copy(inboxSchemaUrl(), say('assistant.copied-schema'))
              }
            >
              {say('assistant.copy-schema')}
            </NewButton>
          </li>
          <li>{say('assistant.step-auth')}</li>
          <li>
            {say('assistant.step-instructions')}
            <textarea
              readOnly
              aria-label={say('assistant.instructions')}
              value={say('assistant.instructions-text')}
              rows={8}
              className={cn(newFieldLook, 'w-full mt-1 h-auto py-2 text-n-xs')}
            />
            <NewButton
              look="secondary"
              className="mt-2 h-9 px-4 text-n-sm"
              onClick={() =>
                copy(
                  say('assistant.instructions-text'),
                  say('assistant.copied-instructions'),
                )
              }
            >
              {say('assistant.copy-instructions')}
            </NewButton>
          </li>
          <li>{say('assistant.step-use')}</li>
        </ol>
        <p className="mt-3 text-n-sm text-n-muted">{say('assistant.update')}</p>
        <p role="status" className="mt-3 min-h-5 text-n-sm text-n-muted">
          {copied}
        </p>
      </SettingsSection>
      {confirm && (
        <NewDialog
          title={
            confirm === 'make'
              ? say('assistant.make-title')
              : say('assistant.drop-title')
          }
          description={
            confirm === 'make'
              ? say('assistant.make-body')
              : say('assistant.drop-body')
          }
          closable={!busy}
          onClose={() => setConfirm(undefined)}
          footer={
            <NewButton
              disabled={busy}
              className="h-9 px-4 text-n-sm"
              onClick={() => void (confirm === 'make' ? make() : drop())}
            >
              {confirm === 'make'
                ? say('assistant.make-confirm')
                : say('assistant.drop-confirm')}
            </NewButton>
          }
        />
      )}
    </>
  )
}
