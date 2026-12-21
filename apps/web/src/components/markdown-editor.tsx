import { useEffect, useRef, useState } from 'react'

import { LinkDialog } from '#/components/link-dialog'
import { EditorContent, useEditor } from '@tiptap/react'
import type { Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { Placeholder } from '@tiptap/extensions'
import { TaskItem } from '@tiptap/extension-task-item'
import { TaskList } from '@tiptap/extension-task-list'
import { Plus } from 'lucide-react'

import { findCommands } from '#/components/markdown-editor/block-commands'
import type { BlockCommand } from '#/components/markdown-editor/block-commands'
import { BlockMenu } from '#/components/markdown-editor/block-menu'
import { FormatMenu } from '#/components/markdown-editor/format-menu'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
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
  placeholder = say('markdown-editor.text'),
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
          <Plus /> {say('markdown-editor.button')}
        </Button>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {say('markdown-editor.span')}
        </span>
      </div>
      <div className="px-4 py-3">
        <EditorContent editor={editor} />
      </div>

      {editor && <FormatMenu editor={editor} onLink={addLink} />}

      {menu && (
        <BlockMenu
          active={active}
          found={found}
          left={menu.left}
          menuRef={menuBox}
          top={menu.top}
          onHover={setActive}
          onKeyDown={onMenuKey}
          onRun={run}
        />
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
