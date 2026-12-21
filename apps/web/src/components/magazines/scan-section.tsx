import { Camera, Plus, Search } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import type { useIssueRegistration } from './use-issue-registration'

import { textOf } from '#/lib/text/text'
import magazinesText from '#/text/magazines.gen'

const say = textOf(magazinesText)
/** Reading the barcode: typed or by a reader, or with the camera. */
export function ScanSection({
  reg,
}: {
  reg: ReturnType<typeof useIssueRegistration>
}) {
  return (
    <section
      aria-label={say('issue-form.button-3')}
      className="mt-8 rounded-2xl border p-4 sm:p-6"
    >
      <label className="text-sm font-medium" htmlFor="magazine-code">
        {say('scan-section.label')}
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="magazine-code"
          ref={reg.scanRef}
          className={inputClassName}
          inputMode="numeric"
          placeholder="4912099710165"
          value={reg.scanValue}
          onChange={(event) => reg.setScanValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              reg.submitScan(event.currentTarget.value)
            }
          }}
          autoComplete="off"
        />
        <Button
          className="shrink-0"
          onClick={() => reg.submitScan(reg.scanValue)}
          disabled={!reg.scanValue.trim()}
        >
          <Search /> {say('scan-section.button')}
        </Button>
        <Button
          className="shrink-0"
          variant="outline"
          onClick={() => reg.setShowScanner(true)}
        >
          <Camera /> {say('scan-section.button-2')}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {say('scan-section.p')}
      </p>
      <Button
        className="mt-3"
        variant="outline"
        size="sm"
        onClick={reg.openBlank}
      >
        <Plus /> {say('scan-section.button-3')}
      </Button>
    </section>
  )
}
