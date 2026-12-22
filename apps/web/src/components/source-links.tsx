import { deployedCommit, sourceRepositoryUrl } from '#/lib/source'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)

/**
 * Where the site's code comes from: the repository, its license, the
 * commit this build was made from (as the build itself reports it: a
 * pointer for checking, not proof, docs/oss-release.md) and the design of
 * the encryption. Shown by every page, in the footer or the new UI's right
 * column.
 */
export function SourceLinks({ className }: { className?: string }) {
  const commit = deployedCommit()
  const link = 'underline underline-offset-2 hover:text-foreground'
  return (
    <p className={cn('flex flex-wrap gap-x-4 gap-y-1', className)}>
      <a href={sourceRepositoryUrl} className={link}>
        {say('site-footer.a')}
      </a>
      <a href={`${sourceRepositoryUrl}/blob/main/LICENSE`} className={link}>
        AGPL-3.0
      </a>
      {commit ? (
        <a
          href={`${sourceRepositoryUrl}/commit/${commit}`}
          className={cn('font-mono', link)}
        >
          {say('site-footer.a-2', { slice: commit.slice(0, 7) })}
        </a>
      ) : (
        <span>{say('site-footer.span')}</span>
      )}
      <a
        href={`${sourceRepositoryUrl}/blob/main/docs/e2ee-design.md`}
        className={link}
      >
        {say('site-footer.a-3')}
      </a>
    </p>
  )
}
