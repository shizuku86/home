import { inputClassName } from '#/components/auth-card'
import { normalizeAmazonProductUrl } from '../../../../shared/amazon-product-url'

/** A book's Amazon product page, cut down to its canonical form on leaving. */
export function AmazonProductUrlInput({
  value,
  onChange,
}: {
  value: string
  onChange: (url: string) => void
}) {
  return (
    <input
      className={inputClassName}
      type="url"
      placeholder="https://www.amazon.co.jp/dp/..."
      value={value}
      onBlur={(event) =>
        onChange(normalizeAmazonProductUrl(event.target.value))
      }
      onChange={(event) => onChange(event.target.value)}
    />
  )
}
