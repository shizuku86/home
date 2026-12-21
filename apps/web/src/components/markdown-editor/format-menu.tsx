import type { Editor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import {
  Bold,
  Code,
  Eraser,
  Italic,
  Link as LinkIcon,
  Strikethrough,
} from 'lucide-react'

import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import markdownEditorText from '#/text/markdown-editor.gen'

const say = textOf(markdownEditorText)
/**
 * Shown over selected text: bold, italic and the like, a link, and one
 * button that takes every format off.
 */
export function FormatMenu({
  editor,
  onLink,
}: {
  editor: Editor
  /** Asks for the link's address. */
  onLink: () => void
}) {
  return (
    <BubbleMenu
      className="flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-0.5 rounded-lg border bg-background p-1 shadow-md sm:max-w-md"
      editor={editor}
      options={{ placement: 'top' }}
    >
      {(
        [
          [
            say('format-menu.map'),
            <Bold key="b" />,
            () => editor.chain().focus().setBold().run(),
          ],
          [
            say('format-menu.map-2'),
            <Italic key="i" />,
            () => editor.chain().focus().setItalic().run(),
          ],
          [
            say('format-menu.map-3'),
            <Strikethrough key="s" />,
            () => editor.chain().focus().setStrike().run(),
          ],
          [
            say('block-commands.label-9'),
            <Code key="c" />,
            () => editor.chain().focus().setCode().run(),
          ],
          [say('format-menu.map-4'), <LinkIcon key="l" />, onLink],
        ] as const
      ).map(([name, icon, apply]) => (
        <Button
          key={name}
          size="sm"
          type="button"
          variant="ghost"
          onClick={apply}
        >
          {icon} {name}
        </Button>
      ))}
      <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />
      <Button
        size="sm"
        type="button"
        variant="ghost"
        onClick={() => editor.chain().focus().unsetAllMarks().unsetLink().run()}
      >
        <Eraser /> {say('format-menu.button')}
      </Button>
    </BubbleMenu>
  )
}
