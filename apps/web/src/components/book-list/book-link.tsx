import { Link } from '@tanstack/react-router'
import { encodeBookId } from '../../../../shared/book-url-id'
import type { ListedBook } from '#/lib/library-cache'
import { useShared } from '#/components/book-list/shared-shelf'

/** The book's title, opening it in the owner's library; plain text on a shelf. */
export function BookLink({
  book,
  className,
  children,
  onClick,
}: {
  book: ListedBook
  className?: string
  children: React.ReactNode
  onClick?: (event: React.MouseEvent) => void
}) {
  if (useShared()) return <span className={className}>{children}</span>
  return (
    <Link
      className={className}
      to="/old/library/$bookId"
      params={{ bookId: encodeBookId(book.id) }}
      onClick={onClick}
    >
      {children}
    </Link>
  )
}
