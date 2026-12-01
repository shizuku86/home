# home.shizuku86.com

[home.shizuku86.com](https://home.shizuku86.com) で提供している個人用サービス
（蔵書・読書メモ、食事・自炊、睡眠の記録など）のソースコードです。公開登録は
受け付けていません（招待した人だけが使える形へ移行する予定です）。

ソースコードは、このサービスで何が行われているかを利用者が確かめられるように公開して
います。サイトのフッターには、配信中のコミットを表示しています。ただし、これは
配信中のプログラムが公開したソースと同じであることの保証ではありません
（[SECURITY.md](SECURITY.md)）。

## エンドツーエンド暗号化の状況

**現在のサービスは、エンドツーエンド暗号化を行っていません。** 蔵書・メモ・記録などの
データは、サーバー（Cloudflare D1）に暗号化せずに保存しており、運営者は読める状態です。
通信は HTTPS で、データベースは Cloudflare の基盤で保存時に暗号化されますが、これらは
運営者から内容を隠すものではありません。

エンドツーエンド暗号化と共有の仕組みは、現在は**設計段階**です。設計書
[docs/e2ee-design.md](docs/e2ee-design.md) のレビューが終わるまで、実装は始めません。
実装を始めたら、この節と、サイトのフッターの表示を更新します。

## License

[GNU Affero General Public License v3.0 only](LICENSE)（`AGPL-3.0-only`）。
このコードを改変してネットワーク越しにサービスとして提供する場合は、その利用者に
改変後のソースコードを提供する必要があります。

## Contributing

Issue と Pull Request を歓迎します。脆弱性は Issue ではなく
[SECURITY.md](SECURITY.md) の方法で報告してください。外部からの Pull Request の CI
には、本番環境の秘密情報とデプロイの権限は渡りません。

## Architecture

| Workspace       | Technology                              | Production URL                   |
| --------------- | --------------------------------------- | -------------------------------- |
| `apps/web`      | TanStack Start, Tailwind CSS, shadcn/ui | `https://home.shizuku86.com`     |
| `apps/api`      | Hono, OpenAPI, Cloudflare Workers       | `https://api.shizuku86.com`      |
| `apps/redirect` | Cloudflare Workers                      | `sizuku86.com` → `shizuku86.com` |

データベースには Cloudflare D1 と Drizzle ORM、認証には Better Auth と Passkey
を使用します。将来の iOS アプリは同じ OpenAPI を利用する Expo アプリとして追加します。

## Requirements

- Node.js 24
- pnpm 10

## Development

```sh
pnpm install
Copy-Item apps/api/.dev.vars.example apps/api/.dev.vars
pnpm --filter @shizuku86/api db:migrate:local
pnpm dev:web
pnpm dev:api
```

Web は `http://localhost:3000`、API は Wrangler が表示するローカル URL で起動します。
APIの疎通確認は `/api/v1/health`、OpenAPI文書は `/api/v1/openapi.json` です。

## Quality checks

```sh
pnpm check
```

Prettier、ESLint、TypeScript、Vitest、全アプリのビルドを順番に実行します。
Pull Request と `main` への push でも GitHub Actions が同じ検査を行います。

## Deployment

CIに成功した `main` はGitHub ActionsからCloudflareへ自動デプロイされます。
GitHubの `production` Environmentへ次のSecretsを登録してください。

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_DEPLOY_API_TOKEN`

APIトークンは対象アカウントと `shizuku86.com`、`sizuku86.com` のZoneだけに
権限を限定してください。トークンをリポジトリや `.env` へ保存しないでください。

認証鍵と唯一登録を許可するメールアドレスは、Cloudflare Workerの暗号化Secrets
`BETTER_AUTH_SECRET` と `AUTH_ALLOWED_EMAIL` に保存します。デプロイ時には、
D1マイグレーション、API、Web、リダイレクトWorkerの順で自動実行されます。

## Authentication bootstrap

本番の公開登録は既定で無効です。最初のアカウントを作るときだけ
`AUTH_SIGN_UP_ENABLED` を `true` に変更してデプロイし、`AUTH_ALLOWED_EMAIL` の
アカウントを作成した直後に `false` へ戻します。ログイン後に複数のPasskeyを
登録できる構成です。

Passkeyをすべて失った場合は、[アカウント復旧手順](docs/account-recovery.md)を参照してください。
