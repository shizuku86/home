import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { KeySetup, KeyUnlock, messageOf } from '#/components/key-forms'
import { Button } from '#/components/ui/button'
import type { Store } from '@shizuku86/e2ee'
import { apiOrigin } from '#/lib/auth-client'
import { loadCrypto, useKeyring } from '#/lib/keyring'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { sameBook } from '#/lib/sealed-books'
import type { BookView } from '#/lib/sealed-books'
import { serverSealed, useSealedLibrary } from '#/lib/sealed-library'

// The library pages show the library only where it is: the plaintext one
// until it moves, the encrypted one once the keys are open
// (docs/e2ee-design.md stage 4, 9.2).

export function LibraryGate({ children }: { children: React.ReactNode }) {
  const { mode } = useSealedLibrary()
  const keyring = useKeyring()
  if (mode === 'opening')
    return (
      <p className="mt-8 text-sm text-muted-foreground" role="status">
        蔵書を開いています…
      </p>
    )
  if (mode === 'sealed-locked')
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8">
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <LockKeyhole className="size-5" aria-hidden="true" />
          蔵書は暗号化されています
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          見るには、この画面で鍵を開いてください。
        </p>
        {keyring.status === 'error' ? (
          <p role="alert" className="mt-6 text-sm text-destructive">
            {keyring.error}
          </p>
        ) : (
          <KeyUnlock />
        )}
      </main>
    )
  return children
}

type Step =
  | { name: 'idle' }
  | { name: 'running'; label: string }
  | { name: 'done' }
  | { name: 'failed'; message: string }

/** The library from the plaintext API, every field of every book. */
async function plaintextBooks() {
  const response = await fetch(`${apiOrigin}/api/v1/books`, {
    credentials: 'include',
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('蔵書を読み込めませんでした。')
  return (await response.json()) as BookView[]
}

function download(bytes: Uint8Array, name: string) {
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: 'application/octet-stream' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Moves the plaintext library into encrypted storage (9.2): an encrypted
 * copy for the user to keep, then every book encrypted here and sent, read
 * back and compared, and only then the switch. The plaintext rows stay on
 * the server until the user agrees to delete them.
 */
export function LibraryMigration() {
  const keyring = useKeyring()
  const library = useSealedLibrary()
  const cache = useLibraryCache()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [step, setStep] = useState<Step>({ name: 'idle' })
  // No books yet (a new account): start encrypted, with nothing to ask.
  const [empty, setEmpty] = useState<'checking' | 'no' | 'moving'>('checking')
  const plain = library.mode === 'plain'
  const ready = keyring.store
  const signedIn = keyring.authUserId
  // Once per user and store; the callbacks below change identity often.
  const tried = useRef<Store | undefined>(undefined)
  const latest = useRef({ library, cache })
  latest.current = { library, cache }
  useEffect(() => {
    if (!plain || !ready || !signedIn || tried.current === ready) return
    tried.current = ready
    const live = { current: true }
    const { open: openLibrary, markSealed } = latest.current.library
    void (async () => {
      try {
        const { revision } = await serverSealed()
        const books = await plaintextBooks()
        if (!live.current) return
        if (books.length > 0) return setEmpty('no')
        setEmpty('moving')
        const audienceId = await ready.privateAudience()
        if (!openLibrary(audienceId)) throw new Error('鍵が閉じました。')
        // Refused (409) if a book was added meanwhile: then move it.
        await markSealed({ audienceId, revision, user: signedIn })
        latest.current.cache.invalidate()
      } catch {
        if (live.current) setEmpty('no')
      }
    })()
    return () => {
      live.current = false
    }
  }, [plain, ready, signedIn])
  if (!plain) return null
  if (step.name === 'done') return null
  if (keyring.status === 'not-set-up')
    return (
      <section className="mb-6">
        <KeySetup />
      </section>
    )
  if (ready && empty !== 'no') return null

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const store = keyring.store
    // The move is for the user signed in now, to the end.
    const user = keyring.authUserId
    if (!store || !user) return
    try {
      setStep({ name: 'running', label: '蔵書を読み込んでいます…' })
      // Read before the books: a change after this point makes the
      // server refuse to record the move, and nothing is left behind.
      const { revision } = await serverSealed()
      const books = await plaintextBooks()
      setStep({ name: 'running', label: '控えを暗号化しています…' })
      const { e2ee, sodium } = await loadCrypto()
      const exported = e2ee.sealExport(
        sodium,
        password,
        {
          userId: e2ee.accountId(sodium, user),
          createdAt: BigInt(Date.now()),
        },
        JSON.stringify({
          schema: 1,
          kind: 'library',
          exportedAt: new Date().toISOString(),
          books,
        }),
      )
      download(
        exported,
        `library-${new Date().toISOString().slice(0, 10)}.shizuku86-export`,
      )
      setStep({
        name: 'running',
        label: `${books.length}冊を暗号化しています…`,
      })
      const audienceId = await store.privateAudience()
      const sealed = library.open(audienceId)
      if (!sealed) throw new Error('鍵が閉じました。もう一度お試しください。')
      await sealed.importBooks(books)
      setStep({ name: 'running', label: '読み直して照合しています…' })
      await sealed.reload()
      const stored = new Map(sealed.list().map((book) => [book.id, book]))
      const differing = books.filter((book) => {
        const back = stored.get(book.id)
        return !back || !sameBook(book, back)
      })
      if (differing.length > 0 || stored.size !== books.length)
        throw new Error(
          `${differing.length}冊が元と一致しませんでした。蔵書は切り替えていません。`,
        )
      await library.markSealed({ audienceId, revision, user })
      cache.invalidate()
      setStep({ name: 'done' })
    } catch (cause) {
      setStep({ name: 'failed', message: messageOf(cause) })
    }
  }

  return (
    <section className="mb-6 rounded-2xl border p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <ShieldCheck className="size-4" aria-hidden="true" />
        蔵書を暗号化する
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        蔵書をこのブラウザで暗号化して保存し直します。移したあとは、サーバーには暗号文しか残らず、サーバーや運営者には読めなくなります。
      </p>
      {keyring.status !== 'unlocked' || !keyring.store ? (
        open ? (
          <KeyUnlock />
        ) : (
          <Button className="mt-3" onClick={() => setOpen(true)}>
            始める
          </Button>
        )
      ) : (
        <form className="mt-4 space-y-3" onSubmit={run}>
          <p className="text-sm">
            はじめに、今の蔵書の控えをファイルとして保存します。控えは、ここで決めるパスワードで暗号化されます（ログインのパスワードと同じものでも構いません）。
          </p>
          <label className="block space-y-1.5 text-sm font-medium">
            控えのパスワード
            <input
              className={inputClassName}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              minLength={12}
              required
            />
          </label>
          {step.name === 'running' && (
            <p role="status" className="text-sm text-muted-foreground">
              {step.label}
            </p>
          )}
          {step.name === 'failed' && (
            <p role="alert" className="text-sm text-destructive">
              {step.message}
            </p>
          )}
          <Button type="submit" disabled={step.name === 'running'}>
            控えを保存して移す
          </Button>
        </form>
      )}
    </section>
  )
}
