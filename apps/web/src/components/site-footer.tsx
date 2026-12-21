import { deployedCommit, sourceRepositoryUrl } from '#/lib/source'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
// Every page shows where its code comes from. The commit is the one this
// build was made from, as the build itself reports it: it is a pointer for
// checking, not proof that the served code matches (docs/oss-release.md).
export function SiteFooter() {
  const commit = deployedCommit()
  return (
    <footer className="border-t px-5 py-4 text-xs text-muted-foreground">
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <a
          href={sourceRepositoryUrl}
          className="underline underline-offset-2 hover:text-foreground"
        >
          {say('site-footer.a')}
        </a>
        <a
          href={`${sourceRepositoryUrl}/blob/main/LICENSE`}
          className="underline underline-offset-2 hover:text-foreground"
        >
          AGPL-3.0
        </a>
        {commit ? (
          <a
            href={`${sourceRepositoryUrl}/commit/${commit}`}
            className="font-mono underline underline-offset-2 hover:text-foreground"
          >
            {say('site-footer.a-2', { slice: commit.slice(0, 7) })}
          </a>
        ) : (
          <span>{say('site-footer.span')}</span>
        )}
        <a
          href={`${sourceRepositoryUrl}/blob/main/docs/e2ee-design.md`}
          className="underline underline-offset-2 hover:text-foreground"
        >
          {say('site-footer.a-3')}
        </a>
      </p>
    </footer>
  )
}
