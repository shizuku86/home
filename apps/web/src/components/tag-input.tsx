import { useState } from 'react'
import { Plus, X } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
interface TagInputProps {
  id: string
  suggestions: string[]
  tags: string[]
  onChange: (tags: string[]) => void
  /** False shows the tags without delete buttons, so tags can only be added. */
  removable?: boolean
  disabled?: boolean
  /** Accessible name of the text field when no visible label points at it. */
  label?: string
}

export function TagInput({
  id,
  suggestions,
  tags,
  onChange,
  removable = true,
  disabled,
  label,
}: TagInputProps) {
  const [value, setValue] = useState('')

  function add() {
    const additions = value
      .split(/[,、]/)
      .map((tag) => tag.trim())
      .filter(Boolean)
    if (additions.length === 0) return
    const next = [...new Set([...tags, ...additions])]
    setValue('')
    if (next.length > tags.length) onChange(next)
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          aria-label={label}
          className={inputClassName}
          disabled={disabled}
          id={id}
          list={`${id}-options`}
          placeholder={say('tag-input.placeholder')}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={add}
          disabled={disabled || !value.trim()}
        >
          <Plus /> {say('tag-input.button')}
        </Button>
      </div>
      <datalist id={`${id}-options`}>
        {suggestions
          .filter((suggestion) => !tags.includes(suggestion))
          .map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
      </datalist>
      {tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
              key={tag}
            >
              {tag}
              {removable && (
                <button
                  type="button"
                  className="rounded-full p-0.5 hover:bg-background"
                  onClick={() => onChange(tags.filter((item) => item !== tag))}
                  aria-label={say('tag-input.aria-label', { tag })}
                >
                  <X className="size-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
