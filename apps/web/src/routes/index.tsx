import { createFileRoute, Link } from '@tanstack/react-router'
import { BookOpen, Cloud, Package, ShieldCheck } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const session = authClient.useSession()
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl items-center px-6 py-16">
      <section>
        <p className="text-sm font-medium text-muted-foreground">
          home.shizuku86.com
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">
          暮らしの情報を、ひとつの場所に。
        </h1>
        <p className="mt-4 max-w-xl leading-7 text-muted-foreground">
          蔵書、日用品、保管場所、期限を管理する個人用サービスです。
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {!session.isPending &&
            (session.data ? (
              <>
                <Button asChild>
                  <Link to="/library">
                    <BookOpen /> 蔵書
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/items">
                    <Package /> 日用品・食品
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/settings/cloudflare">
                    <Cloud /> Cloudflare利用状況
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link to="/settings/security">
                    <ShieldCheck /> セキュリティ設定
                  </Link>
                </Button>
              </>
            ) : (
              <Button asChild>
                <Link to="/login">ログイン</Link>
              </Button>
            ))}
        </div>
      </section>
    </main>
  )
}
