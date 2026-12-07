import { ExternalLink, Pencil } from 'lucide-react'
import { formatAuthors } from '#/components/author-input'
import { formatGenres } from '#/components/book-classification-inputs'
import { coverSources } from '#/components/book-cover'
import { CoverImage } from '#/components/cover-image'
import { Button } from '#/components/ui/button'
import { printedMagazineCode } from '../../../../shared/magazine-code'
import { AmazonLinkNote } from './amazon-link-note'
import { CoverQualitySection } from './cover-quality-section'
import { languageLabel } from './labels'
import { RatingSection } from './rating-section'
import { ReadingStatusSection } from './reading-status-section'
import { ShownToSection } from './shown-to-section'
import { TagSection } from './tag-section'
import { TemporaryPlaceSection } from './temporary-place-section'
import type { Book } from './types'
import { VisibilitySection } from './visibility-section'

/** The book as read: its cover, its data, and the changes made in place. */
export function BookOverview({
  book,
  tagSuggestions,
  onChanged,
  onTagged,
  onEdit,
}: {
  book: Book
  tagSuggestions: string[]
  onChanged: (book: Book) => void
  /** A change that added tags, which are offered from then on. */
  onTagged: (book: Book) => void
  onEdit: () => void
}) {
  return (
    <section className="mt-6 grid gap-8 md:grid-cols-[200px_1fr]">
      <div className="grid content-start gap-3">
        <div className="aspect-[2/3] overflow-hidden rounded-xl bg-muted">
          <CoverImage
            className="h-full w-full object-cover"
            sources={coverSources(book)}
            alt={`${book.title}の表紙`}
          />
        </div>
        <CoverQualitySection book={book} onChanged={onChanged} />
      </div>
      <div>
        <p className="text-sm text-muted-foreground">
          {book.magazine
            ? printedMagazineCode(book.magazine)
            : book.isbn13
              ? `ISBN ${book.isbn13}`
              : 'ISBN未登録'}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          {book.title}
        </h1>
        {book.subtitle && (
          <p className="mt-2 text-lg text-muted-foreground">{book.subtitle}</p>
        )}
        {book.seriesName && (
          <p className="mt-3 text-sm font-medium text-muted-foreground">
            {book.seriesName}
            {book.volumeNumber ? ` ${book.volumeNumber}` : ''}
          </p>
        )}
        {(book.label || book.labelNumber) && (
          <p
            className="mt-1 text-sm text-muted-foreground"
            data-testid="book-label"
          >
            {[book.label, book.labelNumber].filter(Boolean).join(' ')}
          </p>
        )}
        <p className="mt-5">{formatAuthors(book.authors) || '著者未登録'}</p>
        <ReadingStatusSection book={book} onChanged={onChanged} />
        <RatingSection book={book} onRated={onChanged} />
        <TagSection
          book={book}
          suggestions={tagSuggestions}
          onChanged={onTagged}
        />
        <TemporaryPlaceSection book={book} onChanged={onChanged} />
        {book.visibility && (
          <VisibilitySection book={book} onChanged={onChanged} />
        )}
        {book.shownTo && <ShownToSection book={book} onChanged={onChanged} />}
        <dl className="mt-6 grid grid-cols-[6rem_1fr] gap-y-2 text-sm">
          <dt className="text-muted-foreground">ジャンル</dt>
          <dd>{formatGenres(book.genres) || '未設定'}</dd>
          <dt className="text-muted-foreground">しまっている場所</dt>
          <dd>{book.locationName ?? '未登録'}</dd>
          <dt className="text-muted-foreground">出版社</dt>
          <dd>{book.publisher ?? '未登録'}</dd>
          <dt className="text-muted-foreground">出版日</dt>
          <dd>{book.publishedDate ?? '未登録'}</dd>
          <dt className="text-muted-foreground">言語</dt>
          <dd>{languageLabel(book.language)}</dd>
          {book.edition && (
            <>
              <dt className="text-muted-foreground">版数</dt>
              <dd>{book.edition}</dd>
            </>
          )}
          <dt className="text-muted-foreground">Cコード</dt>
          <dd>{book.cCode ?? '未登録'}</dd>
          <dt className="text-muted-foreground">本体価格</dt>
          <dd>
            {book.listPriceExTax == null
              ? '未登録'
              : `${book.listPriceExTax.toLocaleString('ja-JP')}円（税抜）`}
          </dd>
        </dl>
        {book.description && (
          <section aria-labelledby="summary-heading" className="mt-6">
            <h2
              className="text-sm font-medium text-muted-foreground"
              id="summary-heading"
            >
              あらすじ
            </h2>
            <p className="mt-1 whitespace-pre-wrap leading-7 text-muted-foreground">
              {book.description}
            </p>
          </section>
        )}
        <div className="mt-7 flex flex-wrap gap-2">
          <Button onClick={onEdit}>
            <Pencil /> 編集
          </Button>
          {(book.amazonProductUrl || book.amazonUrl) && (
            <Button variant="outline" asChild>
              <a
                href={book.amazonProductUrl || book.amazonUrl || undefined}
                target="_blank"
                rel="noreferrer"
              >
                {book.amazonProductUrl ? 'Amazon販売ページ' : 'Amazonで検索'}{' '}
                <ExternalLink />
              </a>
            </Button>
          )}
        </div>
        <AmazonLinkNote book={book} onChanged={onChanged} />
      </div>
    </section>
  )
}
