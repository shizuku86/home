import { useEffect, useRef, useState } from 'react'

import { LinkDialog } from '#/components/link-dialog'
import { EditorContent, useEditor } from '@tiptap/react'
import type { Editor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { Placeholder } from '@tiptap/extensions'
import { TaskItem } from '@tiptap/extension-task-item'
import { TaskList } from '@tiptap/extension-task-list'
import {
  Bold,
  Code,
  Eraser,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Plus,
  Quote,
  SquareCode,
  Strikethrough,
} from 'lucide-react'

import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

/** A kind of block the menu can turn the current line into, or insert. */
interface BlockCommand {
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

/** Where the menu is open: after a typed `/`, or from the 挿入 button. */
interface MenuState {
  /** The `/` and what follows it, removed when a command runs. */
  slash?: { from: number; to: number }
  query: string
  left: number
  top: number
}

/**
 * A page to write on, like note or Notion. No Markdown has to be known:
 * - `/` (or the 挿入 button) opens a menu of headings, lists, checklists,
 *   quotes and more, narrowed by what is typed after the `/`;
 * - selected text gets a small menu for bold, italic and the like.
 * The Markdown marks themselves (`# `, `- `, `**bold**`) work too, and the
 * text is kept as Markdown.
 *
 * As everywhere on this site, a button does one thing: 太字 makes the text
 * bold and pressing it again keeps it bold; 書式を外す takes formats off.
 *
 * Loaded on its own (`React.lazy`), so pages without it stay light. Made to
 * be reused, for a blog later on.
 */
export default function MarkdownEditor({
  value,
  onChange,
  label,
  placeholder = '書き始める…（「/」でメニュー）',
  className,
}: {
  /** The Markdown to start from; later changes come from the editor. */
  value: string
  onChange: (markdown: string) => void
  label: string
  placeholder?: string
  className?: string
}) {
  const frame = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [active, setActive] = useState(0)
  /** Asking for a link's address. */
  const [linking, setLinking] = useState(false)
  // Read by the editor's key handler, which is set up once.
  const menuRef = useRef(menu)
  menuRef.current = menu
  const activeRef = useRef(active)
  activeRef.current = active
  // After Esc, a `/` stays text until something else is typed.
  const dismissedAt = useRef<number | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true },
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
      Markdown,
    ],
    content: value,
    contentType: 'markdown',
    // Rendered on the client only: the server has no editor to match.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        'aria-label': label,
        'aria-multiline': 'true',
        class: 'markdown-body min-h-48 outline-none',
        role: 'textbox',
      },
      handleKeyDown: (_view, event) => {
        // Keys that confirm a Japanese conversion are the IME's, not ours.
        if (event.isComposing || event.keyCode === 229) return false
        const open = menuRef.current
        if (!open?.slash) return false
        const found = findCommands(open.query)
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (!found.length) return false
          const step = event.key === 'ArrowDown' ? 1 : -1
          setActive((current) => (current + step + found.length) % found.length)
          return true
        }
        if (event.key === 'Enter') {
          const command = found.at(activeRef.current)
          if (!command) return false
          runRef.current(command)
          return true
        }
        if (event.key === 'Escape') {
          dismissedAt.current = open.slash.from
          setMenu(null)
          return true
        }
        return false
      },
    },
    // Without the blank lines the serializer leaves after the last block.
    onUpdate: ({ editor: current }) => {
      onChange(current.getMarkdown().trimEnd())
      followSlash(current)
    },
    onSelectionUpdate: ({ editor: current }) => followSlash(current),
    // Back in the text, a menu opened from the button closes.
    onFocus: () => {
      if (menuRef.current && !menuRef.current.slash) setMenu(null)
    },
  })

  /** Opens, narrows or closes the menu as a `/` is typed. */
  function followSlash(current: Editor) {
    const { $from, empty } = current.state.selection
    const before = $from.parent.textBetween(0, $from.parentOffset, '\n', ' ')
    const typed = empty ? /(?:^|\s)\/([^\s/]{0,20})$/.exec(before) : null
    if (!typed || current.isActive('codeBlock')) {
      if (menuRef.current?.slash) setMenu(null)
      return
    }
    const from = $from.pos - typed[1].length - 1
    if (dismissedAt.current === from) return
    dismissedAt.current = null
    const box = frame.current?.getBoundingClientRect()
    const caret = current.view.coordsAtPos($from.pos)
    if (menuRef.current?.slash?.from !== from) setActive(0)
    setMenu({
      slash: { from, to: $from.pos },
      query: typed[1],
      left: caret.left - (box?.left ?? 0),
      top: caret.bottom - (box?.top ?? 0) + 4,
    })
  }

  function run(command: BlockCommand) {
    if (!editor) return
    const open = menuRef.current
    if (open?.slash)
      editor
        .chain()
        .focus()
        .deleteRange({ from: open.slash.from, to: open.slash.to })
        .run()
    command.run(editor)
    setMenu(null)
  }
  const runRef = useRef(run)
  runRef.current = run

  // A click elsewhere closes the menu opened from the 挿入 button.
  useEffect(() => {
    if (!menu || menu.slash) return
    const close = (event: PointerEvent) => {
      if (!frame.current?.contains(event.target as Node)) setMenu(null)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menu])

  const menuBox = useRef<HTMLDivElement>(null)
  function openFromButton(button: HTMLElement) {
    const box = frame.current?.getBoundingClientRect()
    const at = button.getBoundingClientRect()
    setActive(0)
    setMenu({
      query: '',
      left: at.left - (box?.left ?? 0),
      top: at.bottom - (box?.top ?? 0) + 4,
    })
  }
  // Opened from the button, the menu takes the keyboard: its first item
  // gets the focus, the arrows move it, Enter picks and Esc closes.
  const fromButton = !!menu && !menu.slash
  useEffect(() => {
    if (fromButton)
      menuBox.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [fromButton])
  function onMenuKey(event: React.KeyboardEvent) {
    if (!menu || menu.slash) return
    const items = [
      ...(menuBox.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ??
        []),
    ]
    const at = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next =
        (at + (event.key === 'ArrowDown' ? 1 : -1) + items.length) %
        items.length
      items[next]?.focus()
      setActive(next)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setMenu(null)
      editor?.commands.focus()
    }
  }

  function addLink() {
    if (editor) setLinking(true)
  }

  const found = menu ? findCommands(menu.query) : []

  return (
    <div
      className={cn(
        'relative rounded-xl border bg-background focus-within:ring-2 focus-within:ring-ring',
        className,
      )}
      ref={frame}
    >
      <div className="flex items-center gap-1 border-b px-2 py-1">
        <Button
          aria-expanded={!!menu && !menu.slash}
          className="shrink-0"
          aria-haspopup="menu"
          size="sm"
          type="button"
          variant="ghost"
          onClick={(event) => openFromButton(event.currentTarget)}
        >
          <Plus /> 挿入
        </Button>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          「/」を打っても開けます。文字を選ぶと太字などにできます。
        </span>
      </div>
      <div className="px-4 py-3">
        <EditorContent editor={editor} />
      </div>

      {editor && (
        <BubbleMenu
          className="flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-0.5 rounded-lg border bg-background p-1 shadow-md sm:max-w-md"
          editor={editor}
          options={{ placement: 'top' }}
        >
          {(
            [
              [
                '太字',
                <Bold key="b" />,
                () => editor.chain().focus().setBold().run(),
              ],
              [
                '斜体',
                <Italic key="i" />,
                () => editor.chain().focus().setItalic().run(),
              ],
              [
                '打ち消し線',
                <Strikethrough key="s" />,
                () => editor.chain().focus().setStrike().run(),
              ],
              [
                'コード',
                <Code key="c" />,
                () => editor.chain().focus().setCode().run(),
              ],
              ['リンク', <LinkIcon key="l" />, addLink],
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
            onClick={() =>
              editor.chain().focus().unsetAllMarks().unsetLink().run()
            }
          >
            <Eraser /> 書式を外す
          </Button>
        </BubbleMenu>
      )}

      {menu && (
        <div
          aria-label="挿入するもの"
          className="absolute z-30 max-h-72 w-64 overflow-y-auto rounded-lg border bg-background p-1 shadow-lg"
          ref={menuBox}
          role="menu"
          onKeyDown={onMenuKey}
          style={{ left: Math.max(0, menu.left), top: menu.top }}
        >
          {found.length ? (
            found.map((command, index) => (
              <button
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm [&_svg]:size-4 [&_svg]:shrink-0',
                  index === active ? 'bg-accent' : 'hover:bg-accent',
                )}
                key={command.label}
                role="menuitem"
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => run(command)}
                onMouseEnter={() => setActive(index)}
              >
                {command.icon}
                <span>
                  <span className="block font-medium">{command.label}</span>
                  <span className="block text-xs text-muted-foreground">
                    {command.hint}
                  </span>
                </span>
              </button>
            ))
          ) : (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">
              見つかりません
            </p>
          )}
        </div>
      )}
      <LinkDialog
        open={linking}
        onClose={() => {
          setLinking(false)
          editor?.commands.focus()
        }}
        onLink={(href) => {
          setLinking(false)
          editor?.chain().focus().setLink({ href }).run()
        }}
      />
    </div>
  )
}
