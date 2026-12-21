import {
  BookOpen,
  Languages,
  LibraryBig,
  Eye,
  Moon,
  Sunrise,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserRound,
  UsersRound,
} from 'lucide-react'

/** Every page under 設定, in the order shown. */
export const settingsPages = [
  {
    to: '/settings/profile',
    label: 'プロフィール',
    description: '表示名・自己紹介・アイコン',
    icon: UserRound,
  },
  {
    to: '/settings/accounts',
    label: 'アカウント',
    description: 'アカウントの追加・ID',
    icon: UsersRound,
  },
  {
    to: '/settings/library',
    label: '蔵書の表示',
    description: '一覧を開いたときの並び順・まとめ方・表示',
    icon: BookOpen,
  },
  {
    to: '/settings/shelf',
    label: '本棚の見せ方',
    description: '評価した本だけ見せる・ほかの人が開いたときの表示',
    icon: LibraryBig,
  },
  {
    to: '/settings/sleep',
    label: '睡眠',
    description: '一日の区切り・記録の確認',
    icon: Moon,
  },
  {
    to: '/settings/routine',
    label: '朝の習慣',
    description: '毎朝の手順と順番・ラジオ体操などの動画',
    icon: Sunrise,
  },
  {
    to: '/settings/cleaning',
    label: '掃除',
    description: '毎日チェックする掃除・洗濯の項目と順番',
    icon: Sparkles,
  },
  {
    to: '/people/me',
    label: 'ほかの人からの見え方',
    description: 'ほかの人に見えるプロフィールと本棚',
    icon: Eye,
  },
  {
    to: '/settings/language',
    label: '言語',
    description: '画面に出す言語',
    icon: Languages,
  },
  {
    to: '/settings/security',
    label: 'セキュリティ',
    description: 'Passkey・この端末のデータ・ログアウト',
    icon: ShieldCheck,
  },
  {
    to: '/settings/invites',
    label: '招待',
    description: 'アカウントを作るためのリンク',
    icon: UserPlus,
  },
] as const
