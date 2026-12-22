import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

/** The library's right column: what finds and orders the books. */
export function NewLibraryAside() {
  return (
    <div className="py-3">
      <section
        aria-labelledby="library-tools"
        className="rounded-2xl border border-n-line px-4 py-3"
      >
        <h2 id="library-tools" className="text-n-xl font-bold">
          {say('tools')}
        </h2>
        <p className="mt-2 leading-[1.8] text-n-muted">{say('tools.coming')}</p>
      </section>
    </div>
  )
}
