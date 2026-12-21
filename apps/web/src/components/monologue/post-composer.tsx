import { useState } from 'react'
import { Send } from 'lucide-react'

import { PhotoFields } from '#/components/photos/photo-fields'
import { usePhotoChanges } from '#/components/photos/use-photo-changes'
import { Button } from '#/components/ui/button'
import { monologuePhotoUrl } from '#/lib/monologue/monologue-route'
import { maxPostLength } from '#/lib/monologue/monologue-types'
import type { Post } from '#/lib/monologue/monologue-types'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'
import { PostTextField, lengthOf } from './post-text-field'
import { savePost } from './save-post'
import monologueText from '#/text/monologue.gen'
import { textOf } from '#/lib/text/text'

const say = textOf(monologueText)

const button = () => say('compose.send')

/**
 * Writing a new post, photos included. Once sent, it starts again empty;
 * when a photo was not sent, the post stays here, and sending again sends
 * the rest to it.
 */
export function PostComposer({
  busy,
  onSend,
}: {
  busy: boolean
  /** Runs the saving on the open posts: true once done. */
  onSend: (
    work: (monologue: SealedMonologue) => Promise<unknown>,
  ) => Promise<boolean>
}) {
  // A new post starts from a new form: nothing of the last one stays.
  const [round, setRound] = useState(0)
  return (
    <Composer
      key={round}
      busy={busy}
      onSend={onSend}
      onDone={() => setRound((n) => n + 1)}
    />
  )
}

function Composer({
  busy,
  onSend,
  onDone,
}: {
  busy: boolean
  onSend: (
    work: (monologue: SealedMonologue) => Promise<unknown>,
  ) => Promise<boolean>
  onDone: () => void
}) {
  const [text, setText] = useState('')
  const [id] = useState(() => crypto.randomUUID())
  const [saved, setSaved] = useState<Post>()
  const [sending, setSending] = useState(false)
  const photos = usePhotoChanges([])
  const empty = !text.trim() && !photos.kept.length && !photos.added.length
  const over = lengthOf(text) > maxPostLength
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (empty || over) return
        const changes = photos.changes()
        setSending(true)
        void onSend((monologue) =>
          savePost(monologue, {
            id,
            saved,
            text,
            photos: changes,
            button: button(),
            onPostSaved: setSaved,
          }),
        ).then((done) => {
          setSending(false)
          if (done) onDone()
        })
      }}
    >
      <fieldset disabled={busy}>
        <PostTextField
          label={say('compose.field')}
          value={text}
          onChange={setText}
        />
      </fieldset>
      <PhotoFields
        busy={busy}
        open={monologuePhotoUrl}
        photos={photos}
        saveLabel={button()}
      />
      <div className="mt-4 flex justify-end">
        <Button
          type="submit"
          disabled={busy || photos.preparing || empty || over}
        >
          <Send /> {sending ? say('compose.sending') : button()}
        </Button>
      </div>
    </form>
  )
}
