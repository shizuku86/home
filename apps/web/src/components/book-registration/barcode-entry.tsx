import { useState } from 'react'
import type { RefObject } from 'react'
import { Camera, Search } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import bookRegistrationText from '#/text/book-registration.gen'

const say = textOf(bookRegistrationText)
/**
 * The field a barcode reader types into. It is a buffer apart from the
 * form's ISBN, so a price code scanned right after an ISBN never joins it.
 */
export function BarcodeEntry({
  inputRef,
  searching,
  onCode,
  onCamera,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  searching: boolean
  onCode: (value: string) => void
  onCamera: () => void
}) {
  const [value, setValue] = useState('')
  function submit(code: string) {
    // Clear at once: a reader sends the price code right behind the ISBN.
    setValue('')
    onCode(code)
  }
  return (
    <section
      id="book-registration"
      aria-label={say('barcode-entry.aria-label')}
      className="mt-8 scroll-mt-6 rounded-2xl border p-4 sm:p-6"
    >
      <label className="text-sm font-medium" htmlFor="isbn">
        {say('barcode-entry.label')}
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="isbn"
          ref={inputRef}
          className={inputClassName}
          inputMode="numeric"
          placeholder="9784101010014"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submit(event.currentTarget.value)
            }
          }}
          autoComplete="off"
        />
        <Button onClick={() => submit(value)} disabled={!value.trim()}>
          <Search />{' '}
          {searching
            ? say('barcode-entry.button')
            : say('barcode-entry.button-2')}
        </Button>
        <Button variant="outline" onClick={onCamera}>
          <Camera /> {say('barcode-entry.button-3')}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {say('barcode-entry.p')}
      </p>
    </section>
  )
}
