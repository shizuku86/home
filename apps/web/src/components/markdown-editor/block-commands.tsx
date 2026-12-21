import type { Editor } from '@tiptap/react'
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  SquareCode,
} from 'lucide-react'

import { textOf } from '#/lib/text/text'
import markdownEditorText from '#/text/markdown-editor.gen'

const say = textOf(markdownEditorText)
/** A kind of block the menu can turn the current line into, or insert. */
export interface BlockCommand {
  label: string
  hint: string
  /** Other words it is found by, after a `/`. */
  keywords: string[]
  icon: React.ReactNode
  /** Sets the block (pressing it again changes nothing). */
  run: (editor: Editor) => void
}

/** Wraps the line in a list unless it already is one of that kind. */
const intoList = (
  editor: Editor,
  type: 'bulletList' | 'orderedList' | 'taskList',
) => {
  if (editor.isActive(type)) return
  const chain = editor.chain().focus()
  if (type === 'bulletList') chain.toggleBulletList().run()
  else if (type === 'orderedList') chain.toggleOrderedList().run()
  else chain.toggleTaskList().run()
}

export const blockCommands: BlockCommand[] = [
  {
    get label() {
      return say('block-commands.label')
    },
    get hint() {
      return say('block-commands.hint')
    },
    keywords: ['text', 'paragraph', 'ほんぶん'],
    icon: <Pilcrow />,
    run: (editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    get label() {
      return say('block-commands.label-2')
    },
    get hint() {
      return say('block-commands.hint-2')
    },
    keywords: ['h1', 'heading', 'みだし'],
    icon: <Heading1 />,
    run: (editor) => editor.chain().focus().setHeading({ level: 1 }).run(),
  },
  {
    get label() {
      return say('block-commands.label-3')
    },
    get hint() {
      return say('block-commands.hint-3')
    },
    keywords: ['h2', 'heading', 'みだし'],
    icon: <Heading2 />,
    run: (editor) => editor.chain().focus().setHeading({ level: 2 }).run(),
  },
  {
    get label() {
      return say('block-commands.label-4')
    },
    get hint() {
      return say('block-commands.hint-4')
    },
    keywords: ['h3', 'heading', 'みだし'],
    icon: <Heading3 />,
    run: (editor) => editor.chain().focus().setHeading({ level: 3 }).run(),
  },
  {
    get label() {
      return say('block-commands.label-5')
    },
    get hint() {
      return say('block-commands.hint-5')
    },
    keywords: ['list', 'bullet', 'かじょうがき'],
    icon: <List />,
    run: (editor) => intoList(editor, 'bulletList'),
  },
  {
    get label() {
      return say('block-commands.label-6')
    },
    get hint() {
      return say('block-commands.hint-6')
    },
    keywords: ['number', 'ordered', 'ばんごう'],
    icon: <ListOrdered />,
    run: (editor) => intoList(editor, 'orderedList'),
  },
  {
    get label() {
      return say('block-commands.label-7')
    },
    get hint() {
      return say('block-commands.hint-7')
    },
    keywords: ['todo', 'check', 'task', 'ちぇっく'],
    icon: <ListChecks />,
    run: (editor) => intoList(editor, 'taskList'),
  },
  {
    get label() {
      return say('block-commands.label-8')
    },
    get hint() {
      return say('block-commands.hint-8')
    },
    keywords: ['quote', 'いんよう'],
    icon: <Quote />,
    run: (editor) => {
      if (!editor.isActive('blockquote'))
        editor.chain().focus().setBlockquote().run()
    },
  },
  {
    get label() {
      return say('block-commands.label-9')
    },
    get hint() {
      return say('block-commands.hint-9')
    },
    keywords: ['code', 'こーど'],
    icon: <SquareCode />,
    run: (editor) => editor.chain().focus().setCodeBlock().run(),
  },
  {
    get label() {
      return say('block-commands.label-10')
    },
    get hint() {
      return say('block-commands.hint-10')
    },
    keywords: ['hr', 'divider', 'line', 'くぎり'],
    icon: <Minus />,
    run: (editor) => editor.chain().focus().setHorizontalRule().run(),
  },
]

/** The commands a query after `/` finds. */
export function findCommands(query: string) {
  const words = query.normalize('NFKC').toLowerCase().trim()
  if (!words) return blockCommands
  return blockCommands.filter((command) =>
    [command.label, ...command.keywords].some((name) =>
      name.toLowerCase().includes(words),
    ),
  )
}
