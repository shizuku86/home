import {
  Cloud,
  Eye,
  Moon,
  ShieldCheck,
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
    to: '/settings/sleep',
    label: '睡眠',
    description: '一日の区切り・記録の確認',
    icon: Moon,
  },
  {
    to: '/people/me',
    label: 'ほかの人からの見え方',
    description: 'ほかの人に見えるプロフィールと本棚',
    icon: Eye,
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
  {
    to: '/settings/cloudflare',
    label: 'Cloudflare利用状況',
    description: '無料枠に対する使用量',
    icon: Cloud,
  },
] as const
