# 2026-10-30 セキュリティ監査調査

## 結論と制約

リポジトリと親ディレクトリに AGENTS.md は存在しなかった。既存の
`docs/staging-security.md`、`docs/web-security-headers.md`、テストと workflow に従って調査した。
セッション引き渡しとスキャン結果検証の不具合を修正したが、**依存更新とステージングでの検証は未完了**。
コミット、push、デプロイ、実際の認証情報へのアクセス、active scan の実行は行っていない。

この環境では npm、GitHub API、ステージングの名前解決に失敗した。
`pnpm update -r` による対象直接依存の更新は `ERR_PNPM_META_FETCH_FAIL` /
`getaddrinfo EAI_AGAIN registry.npmjs.org`、`pnpm audit --json` は監査 API に対する
`EAI_AGAIN` で終了した。manifest と lockfile は変更されていない。
公開アドバイザリはブラウズ経由で参照できたが、npm 配布物、現在の dist-tag、互換性は確認できていない。
取得していないパッケージの integrity や解決結果を手作業で作っていない。

## 実際の導入バージョン

`pnpm-lock.yaml`、各 `package.json`、`pnpm list -r --depth 0` と
`pnpm why -r seroval source-map-js esbuild @vitest/mocker @tanstack/start-server-core`
を照合した。以下の導入版は今回の作業後も変わっていない。修正後の解決バージョンは未取得。

| 対象                                   | 導入版                     | 更新候補の下限             | 依存の種類・経路                                                                 |
| -------------------------------------- | -------------------------- | -------------------------- | -------------------------------------------------------------------------------- |
| better-auth                            | 1.7.5                      | 1.7.7                      | API / Web の直接依存                                                             |
| @better-auth/passkey / drizzle-adapter | 1.7.5                      | Better Auth と同一リリース | passkey は API / Web、adapter は API の直接依存                                  |
| @tanstack/react-start                  | 1.168.56                   | 1.168.60                   | Web の直接依存                                                                   |
| @tanstack/start-server-core            | 1.169.37                   | 1.169.39                   | react-start / react-start-server / start-plugin-core からの推移依存              |
| seroval                                | 1.5.6 / 1.6.7              | 1.6.11                     | solid-js / seroval-plugins、および TanStack router-core / Start 系からの推移依存 |
| hono                                   | 4.13.8                     | 4.13.11                    | API の直接依存                                                                   |
| zod                                    | 4.6.5                      | 4.6.6                      | API の直接依存、zod-openapi 経由でも使用                                         |
| vite                                   | 8.3.0                      | 8.3.3                      | Web の開発直接依存、プラグイン等の peer 解決にも使用                             |
| vitest / @vitest/mocker                | 5.0.1                      | 5.0.3                      | root の開発直接依存 / その推移依存                                               |
| source-map-js                          | 1.2.1                      | 1.2.2                      | postcss / @tailwindcss/node からの推移依存                                       |
| esbuild                                | 0.18.20 / 0.25.12 / 0.28.1 | 0.25.0                     | 旧版は drizzle-kit → @esbuild-kit/esm-loader → core-utils。新しい経路も併存      |

Better Auth の optional peer 解決により、API の依存ツリーにも react-start、solid-js、
seroval などが現れる。これは API が Start のサーバー機能を実行している証拠ではない。
`apps/api/src/auth.ts` は `better-auth/minimal` を使う。
開発用ツールに至る peer 経路もあり、監査の分類と実行時到達性は区別する必要がある。

## 適用可能性と参照証拠

- Better Auth: [GHSA-965c-763c-88jm](https://github.com/better-auth/better-auth/security/advisories/GHSA-965c-763c-88jm)、
  [GHSA-r4xp-prcw-77qf](https://github.com/better-auth/better-auth/security/advisories/GHSA-r4xp-prcw-77qf)。
  `apps/api/src/auth.ts` の plugins は passkey のみ。パスワード認証は有効だが、
  Magic Link、OAuth Proxy、socialProviders、Generic OAuth の設定は見つからなかった。
  したがって、この二件の認証回避の成立条件は現在の設定から確認できない。
  導入版は対象範囲なので、関連パッケージを同一リリースへ更新する必要は残る。
  パッチは状態やリンクの互換性に注意が必要であり、OAuth 設定を追加して回避しようとはしない。
- TanStack: [GHSA-qx66-fv34-fjm8](https://github.com/TanStack/router/security/advisories/GHSA-qx66-fv34-fjm8)。
  `apps/web/src/worker.ts` は Start の server-entry を呼び出す。アドバイザリ対象版の
  framework が配置対象になっている。server-function 応答経路の本番での悪用は検証していない。
- seroval: [GHSA-f86p-h4j2-7qgj](https://github.com/advisories/GHSA-f86p-h4j2-7qgj)、
  [GitHub Security Lab GHSL-2026-200](https://securitylab.github.com/advisories/GHSL-2026-200_Seroval/)。
  両方の導入系列を確認した。問題ごとに影響範囲が異なるため、すべての旧版がすべての問題に
  該当するとは断定しない。API / Web のアプリコードに直接の seroval 呼び出しはなく、
  framework 経由の未信頼データの到達性は追加確認が必要。更新時には両系列と plugins の整合を確認する。
- Hono: [GHSA-5r4p-p66f-jhc7](https://github.com/honojs/hono/security/advisories/GHSA-5r4p-p66f-jhc7)。
  `apps/api/src/index.ts` は secureHeaders、CORS、Origin チェック、認証レート制限を設定する。
  アプリ内に serveStatic の利用はない。Web 静的配信は Cloudflare ASSETS。
  この静的パスの二重デコードによる middleware 回避経路は確認できない。対象版の解消は未完了。
- Zod: [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)。
  `apps/api/src/books.ts` は書籍の JSON、検索 query、path を zod-openapi で検証し、
  authors / copies 配列に件数上限がない。tags には上限がある。
  `items.ts`、`meals.ts` にも外部入力の検証がある。
  入力検証に該当版が使われるため更新が必要であり、DoS 発生や未認証での悪用は実証していない。
- 開発依存について、表の下限は依頼に提示された監査証拠に基づく候補であり、新しい完全な
  監査結果ではない。特に esbuild の古い経路は migration 用 CLI に属する。
  一括 override は 0.x の互換性を保証しないため、親の更新可否と migration 生成の検証が必要。

## ZAP Web / API

Issue #37 / #38 の本文と添付結果は取得できず、依頼文の要約と現リポジトリを比較した。
`apps/web/src/server/security.ts`、`src/worker.ts`、本番・staging 両方の Wrangler 設定に
既に以下があり、今回は変更していない。

- Worker を静的配信より先に実行し、SSR / 静的ファイルの両方にヘッダーを付加する。
- Web の正確な二つのホストだけで HTTP → HTTPS 308。パス、query、メソッドを維持する。
- HTTPS に HSTS、全応答に X-Frame-Options DENY、nosniff、Referrer-Policy、Permissions-Policy。
- CSP は Report-Only。Start の inline hydration、inline style、API 接続、HTTPS 書影を許可。
  カメラによる ISBN スキャン、WebAuthn を Permissions Policy で許可する。

設定の存在は 2026-10-28 のスキャン先で配信済みだった証拠ではない。
Cloudflare の zone、WAF、Worker より前の応答設定はリポジトリ外で、未確認。
COOP / COEP / CORP は未設定。クロスオリジン API と外部書影があり、ブラウザーでの互換性を
確認できていないため追加しなかった。cross-origin isolation を必要とする機能も確認していない。
CSP の強制化とこれらの導入は、実リソース、ログイン、WebAuthn、埋め込みの確認後に判断する。
API のダミーパスの 4xx やキャッシュ指摘だけを根拠にキャッシュ・認証設定を変更していない。
情報漏えい、本番への影響、情報レベルの ZAP 指摘の脆弱性は実証していない。

## スキャン関連の変更

1. `scripts/staging-session.mjs` は GITHUB_ENV に改行ではなく文字列 `\\n` を書いていた。
   三つの環境変数に分かれず、ZAP_AUTH_HEADER_VALUE 等が次のステップに渡らない。
   `scripts/zap-auth-environment.mjs` で実際の改行を生成し、値の改行混入も拒否するよう修正した。
   人工 Cookie で環境変数の読み取り形式を検証する回帰テストを追加。
2. `.github/workflows/security-active-scan.yml` の API job は always() により、上流の
   healthy staging 検証が失敗・skip でも実行し得た。validate-targets を直接 needs に加え、
   成功を必須にした。Web scan の失敗後も API scan を続行する意図は維持する。
3. `scripts/zap-severity-gate.mjs` は `{}` を「ブロック対象なし」と扱っていた。
   スキャン先 site と alerts 配列を必須にし、空・不完全な結果を成功扱いしないテストを追加した。
   これはスキャン終了そのものの証明にはならず、GitHub の job と生成 artifact の確認も必要。
4. `e2e/authenticated-staging.spec.ts` に、正確な staging ホストだけを対象とする
   HTTP 転送、通常ページ、login、404 の主要ヘッダー検証を追加。
   既存 staging gate の Playwright 実行で認証済みデータ表示のテストと併せて走る。

run 40956393164 のログは GitHub API の DNS 解決失敗、ブラウズ経由でも取得失敗。
上記はソース上で確認した不具合であり、その run の失敗原因とは断定できない。
scanner の固定 action 実装も参照した。Cookie の環境変数は Docker に渡される設計だった。
[Web action](https://github.com/zaproxy/action-full-scan/blob/3c58388149901b9a03b7718852c5ba889646c27c/index.js)、
[API action](https://github.com/zaproxy/action-api-scan/blob/5158fe4d9d8fcc75ea204db81317cce7f9e5453d/index.js)。
workflow の既存 `-z` の引用符には追加の修正根拠はなかった。

## 実行した検証

| 検証                                                       | 結果                                                                                     |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `node scripts/check-security-boundaries.mjs`               | 成功                                                                                     |
| `node node_modules/vitest/vitest.mjs run`                  | 13 files / 117 tests 成功                                                                |
| `node node_modules/eslint/bin/eslint.js .`                 | 成功                                                                                     |
| `pnpm typecheck`                                           | API / redirect / Web 成功                                                                |
| `pnpm build`                                               | API / redirect dry-run、Web build 成功。デプロイなし                                     |
| Prettier 全体 check / workflow YAML parse / git diff check | 成功                                                                                     |
| Playwright staging spec の discovery                       | 2 tests 認識                                                                             |
| Playwright staging spec の実行                             | ヘッダーテストは staging URL 未指定で skip、既存の認証テストは Chromium 未導入で起動失敗 |
| `pnpm audit --json`                                        | npm DNS エラーで失敗。脆弱性なしとは判定できない                                         |
| 直接依存の `pnpm update -r ... --ignore-scripts`           | npm DNS エラーで失敗。manifest / lockfile は不変                                         |
| staging Web HTTP / HTTPS の curl HEAD                      | DNS エラーで失敗。転送とヘッダーの実配信は未確認                                         |
| ZAP の完了・新規レポート生成                               | 未確認。実環境のスキャンを起動していない                                                 |

Node は直接実行時 24.22.1。導入済み pnpm の実行ファイルは組み込み Node 20.11.1 として
engine warning を出した。vitest / eslint / prettier は Node 24 から直接実行した。
型検査・ビルド時に生成された routeTree の付随差分は戻し、アプリのルートは変更していない。

## 残作業

ネットワーク接続できる同リポジトリの作業環境で、まず表の直接依存と Better Auth 関連を更新し、
推移依存の seroval 両系列、start-server-core、mocker、source-map-js、古い esbuild が残っていないか
依存ツリーと監査で再確認する。親が旧版を固定する場合のみ、互換性を検証した限定 override を検討する。
実際の旧→新解決版、frozen-lockfile install、監査、既存チェックの結果を記録する必要がある。

run 40956393164 の失敗 job / step とログ、Issue #37 / #38 と artifact を取得して切り分ける。
今回の修正だけでスキャン復旧済みと扱わない。別途許可されたステージングへの適用後、
追加した Playwright spec と既存認証テスト、静的 JS/CSS のヘッダー、ログアウト、Passkey 登録・ログイン、
カメラ、書影、API を確認し、定期スキャンを再実行する。Web / API 両方の正常終了と
`report_json.json` / artifact の実生成・対象 URL を確認して初めて検証完了とする。
