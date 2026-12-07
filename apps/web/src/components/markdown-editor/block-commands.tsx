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
    label: '本文',
    hint: 'ふつうの文章',
    keywords: ['text', 'paragraph', 'ほんぶん'],
    icon: <Pilcrow />,
    run: (editor) => editor.chain().focus().setParagraph().run(),
  },
  {
    label: '見出し1',
    hint: '大きな見出し',
    keywords: ['h1', 'heading', 'みだし'],
    icon: <Heading1 />,
    run: (editor) => editor.chain().focus().setHeading({ level: 1 }).run(),
  },
  {
    label: '見出し2',
    hint: '中くらいの見出し',
    keywords: ['h2', 'heading', 'みだし'],
    icon: <Heading2 />,
    run: (editor) => editor.chain().focus().setHeading({ level: 2 }).run(),
  },
  {
    label: '見出し3',
    hint: '小さな見出し',
    keywords: ['h3', 'heading', 'みだし'],
    icon: <Heading3 />,
    run: (editor) => editor.chain().focus().setHeading({ level: 3 }).run(),
  },
  {
    label: '箇条書き',
    hint: '・で始まる行',
    keywords: ['list', 'bullet', 'かじょうがき'],
    icon: <List />,
    run: (editor) => intoList(editor, 'bulletList'),
  },
  {
    label: '番号付きリスト',
    hint: '1. 2. 3. と続く行',
    keywords: ['number', 'ordered', 'ばんごう'],
    icon: <ListOrdered />,
    run: (editor) => intoList(editor, 'orderedList'),
  },
  {
    label: 'チェックリスト',
    hint: 'チェックを付けられる行',
    keywords: ['todo', 'check', 'task', 'ちぇっく'],
    icon: <ListChecks />,
    run: (editor) => intoList(editor, 'taskList'),
  },
  {
    label: '引用',
    hint: '人の言葉や本の一節',
    keywords: ['quote', 'いんよう'],
    icon: <Quote />,
    run: (editor) => {
      if (!editor.isActive('blockquote'))
        editor.chain().focus().setBlockquote().run()
    },
  },
  {
    label: 'コード',
    hint: '等幅の文字で書くかたまり',
    keywords: ['code', 'こーど'],
    icon: <SquareCode />,
    run: (editor) => editor.chain().focus().setCodeBlock().run(),
  },
  {
    label: '区切り線',
    hint: '横線で区切る',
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
