# 2026-11-03 依存更新と DNS/TLS 調査

manifest・override・ロック・導入済み依存ツリーの更新を確認した。
更新後の frozen install と依存経路の検証は成功した。
保存済みの完全な依存監査は24件の脆弱性を報告している。未解消分の暫定リスク受容を下記に記録した。
更新後のステージング検証は未完了。

既存の作業ツリーにあった更新を引き継ぎ、ロック・導入済みツリーと検証結果を再確認した。
リポジトリ内と親ディレクトリの探索では AGENTS.md は見つからなかった。
commit、push、デプロイ、秘密情報の参照、外部設定の変更は行っていない。
`routeTree.gen.ts` の Register 追記は更新後のルート生成器が出力する型登録であり、
実際のルート構造は変わっていない。

## 監査証拠と変更の対応

broker 証拠は `security-2026-11-03-9a5ce222b9c8.json`、生成時刻
`2026-11-03T00:25:36.349Z`。GitHub API 本文、npm 配布情報、research を区別して読んだ。
`apps__api` / `apps__web` は監査の workspace 経路表記であって npm パッケージではない。
それらへの npm E404 はアプリ依存の欠損を意味しない。

以下の「現在」は今回ロックと `pnpm why -r` で照合した解決版。

| 対象                        | 現在の解決版     | 今回の指定・理由                                                                     |
| --------------------------- | ---------------- | ------------------------------------------------------------------------------------ |
| better-auth                 | 1.7.7            | API/Web とも1.7.7固定。API の drizzle-adapter と両方の passkey も1.7.7に揃える       |
| @tanstack/react-start       | 1.169.4          | Web 直接依存を ^1.168.60 に変更                                                      |
| @tanstack/start-server-core | 1.169.45         | Start の更新を優先し、<1.169.39 の経路のみ ^1.169.39 に override                     |
| seroval                     | 1.6.11           | 既存 override を1.6.11固定へ更新。Solid の ~1.5.4 を超えるため通常値の往復検証を維持 |
| zod                         | 4.6.7            | API の latest を ^4.6.6 に変更                                                       |
| hono                        | 4.13.16          | API を ^4.13.11 に変更                                                               |
| vite                        | 8.3.5            | Web を ^8.3.3、既存8.x系列の脆弱経路のみ ^8.3.3 に override                          |
| vitest / @vitest/mocker     | 5.1.0            | root Vitest を ^5.0.3 に更新し、親が同系列の mocker を解決する方法を選択             |
| source-map-js               | 1.2.2            | <1.2.2 の経路だけ ^1.2.2 に override。PostCSS/Tailwind の再解決でも範囲内更新可能    |
| esbuild                     | 0.25.12 / 0.28.1 | @esbuild-kit/core-utils の子のみ0.25.12に固定。他の0.x系列は強制置換しない           |

- Better Auth の [GHSA-965c-763c-88jm](https://github.com/advisories/GHSA-965c-763c-88jm)、
  [GHSA-r4xp-prcw-77qf](https://github.com/advisories/GHSA-r4xp-prcw-77qf) は、
  broker の GitHub API `first_patched_version` が1.7.7。
  API 本文の「まだ未配布」は同時取得の npm latest 1.7.15 と整合しないため、
  現在の配布状況の判断には使用しない。関連 adapter/passkey 1.7.7 の個別配布情報は
  broker に収録されていないが、現在のロックと導入済みツリーでは1.7.7を確認した。
- TanStack の [GHSA-qx66-fv34-fjm8](https://github.com/TanStack/router/security/advisories/GHSA-qx66-fv34-fjm8)
  は GitHub API と監査レコードの両方が Start 1.168.60 / server-core 1.169.39 を示す。
  `apps/web/src/worker.ts` は Start server-entry を利用する。
- Seroval の [GHSA-f86p-h4j2-7qgj](https://github.com/advisories/GHSA-f86p-h4j2-7qgj)、
  mocker の [GHSA-qxg6-89mg-rqv8](https://github.com/vitest-dev/vitest/security/advisories/GHSA-qxg6-89mg-rqv8)、
  Vite の [GHSA-rq7h-c2jc-7f22](https://github.com/vitejs/vite/security/advisories/GHSA-rq7h-c2jc-7f22)
  の下限は user 指定、broker GitHub API、research と保存済み部分監査を照合した。
  Zod の修正下限4.6.6は user 指定によるもので、今回の broker research は確認不能と明記している。
  Seroval と Vite の全アドバイザリを網羅できたとは判断していない。
- Hono の [GHSA-5r4p-p66f-jhc7](https://github.com/advisories/GHSA-5r4p-p66f-jhc7)、
  source-map-js の [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q)、
  esbuild の [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99)、
  launch-editor の [GHSA-698v-4r3x-3vcv](https://github.com/advisories/GHSA-698v-4r3x-3vcv)
  は既存の `broker-audit-truncated.txt` にレコードがある。
  この保存ファイルの取得元と今回の broker JSON の同一性は確認できない。

broker の npm 候補は Start 1.169.4、server-core 1.169.45、Seroval 1.7.7、
Zod 4.6.7、Hono 4.13.16、Vite 8.3.5、mocker 5.1.0、source-map-js 1.2.2、
esbuild 0.28.2。不要な系列変更を避けるため、修正下限と既存互換系列を指定した。

古い esbuild の経路は `drizzle-kit@0.31.10 → @esbuild-kit/esm-loader@2.6.5 →
@esbuild-kit/core-utils@3.3.2 → esbuild@0.18.20`。
Drizzle Kit の新しい配布版・依存メタデータは broker にないため、親の更新だけで
解消できるとは確認できない。限定 override により現在の経路は esbuild 0.25.12 に更新済み。
実ローダーのTypeScript変換・source mapテストは成功した。migration 生成の無差分確認は未実施。
他の esbuild 0.25.12 / 0.28.1 は今回指定の修正下限を満たす。

## 監査の件数差・完全出力

今回の broker `npm.audit` は終了0、advisories/actions/muted が空、重大度別すべて0、
総依存395（devDependencies/optionalDependencies は0）。取得 stdout 全文を
`security/dependency-audit/broker-audit-current.json` に保存した。
ただし broker は元コマンド、対象ロックのハッシュ、prod-only等の対象範囲を記録していない。
このため更新後 workspace 全体の監査合格とは判断できない。

開始時から存在した `broker-audit-truncated.txt` は末尾 `[truncated]` の不完全なJSONで、
完全な6レコード・5種類のGHSA（TanStack の同一GHSAが2パッケージ）、7件目は途中で切れている。
metadata がないので当時のサマリー件数も未掲載の問題も照合不能。
今回の broker 出力とは別の証拠として扱い、元の一覧とサマリーの不一致原因は未確定とする。
レコード数・GHSA数・依存経路数は別の集計単位であり、混同しない。

この pnpm workspace での再現可能な監査コマンドを追加した。

```bash
pnpm audit:dependencies
```

`scripts/dependency-audit.sh` がリトライ0、接続タイムアウト15秒で
`pnpm audit --json` を実行し、stdout/stderr/終了コード/開始時刻を別ファイルに保存する。
`scripts/dependency-audit.mjs` はロックの SHA-256、metadata、全レコードの
ID/GHSA/モジュール/重大度/経路と、異なる GHSA の数を `result.json` に保存する。
JSON不正・接続エラー・metadata欠落は `complete: false`、件数は `null` とし、
「脆弱性ゼロ」と誤認しない。raw 出力は再整形・切り詰めしない。

保存済みの更新後ロックに対する監査は `complete: true`、24レコード、ユニークGHSAも24。
重大度は critical 1、high 8、moderate 12、low 3、info 0、総依存638。
`audit-full.json` は advisories と metadata を含み、`audit-stderr.txt` は空。
終了1は脆弱性検出を伴う完了結果であり、接続失敗ではない。
`result.json` の lockfileSha256 は
`606ac35a3d93b01cea66bb0023f3a06b029d8ea5dec98906719110d279421b76` で、
現在の `pnpm-lock.yaml` の SHA-256 と一致する。保存証拠に `EAI_AGAIN` はない。
今回のレビュー修正では監査を再取得せず、この完全出力を保持して照合した。

broker の395依存・0件とローカルの638依存・24件は、対象依存数が異なる別の結果。
両者の metadata は dev/optional が0だが、それだけで prod-only と推定できない。
broker の対象ロックとコマンドが不明なため、差の原因や除外依存を断定せず、
現在のロックについてはハッシュを照合できるローカルの完全結果を採用する。

## 未解消24件の暫定リスク受容

今回は依存の追加更新を行わず、以下を今回の変更範囲における暫定的な受容判断として記録する。
脆弱性の解消や監査合格を意味しない。対象はすべて開発・ビルドツールを起点とする経路で、
API/Web のアプリケーションソースにこれら5パッケージの参照は見つからなかった。
ただし開発依存という分類だけでは本番Workerへの非収録を保証しない。
成果物の依存解析は未実施であり、ビルド時・開発端末・CIへのリスクは残る。

| パッケージ    | 解決版 → 修正版下限 | 保存監査の件数                    | 経路・受容理由                                                                                                                                                                                     |
| ------------- | ------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| shell-quote   | 1.10.0 → 1.11.0     | critical 1                        | web → @tanstack/devtools-vite → @tanstack/devtools-bundler-core → launch-editor。エディタ起動時のコマンド注入リスクを受容。開発ツール経路に限定されるが、開発端末でのコード実行リスクは残る。      |
| launch-editor | 2.14.1 → 2.14.2     | high 1、moderate 2                | 同上。Windowsの引数エスケープ・存在確認回避、エディタCLI引数解釈の問題。shell-quoteと一緒に親ツール経由で更新・互換性確認するため今回は保留。                                                      |
| undici        | 7.29.0 → 7.30.1     | high 6、moderate 9、low 3（計18） | api → wrangler → miniflare。ローカルWorker実行用のHTTP/TLS・WebSocket処理にDoS、証明書検証回避、情報漏えい等のリスク。Worker本体での利用は確認されず、親ツールとの互換性確認を優先して今回は保留。 |
| sharp         | 0.35.4 → 0.35.5     | high 1                            | api → wrangler → miniflare。librsvgの脆弱性。ローカル画像処理経路でのリスクを受容。ネイティブ依存を伴い、親ツールと合わせた導入・実行確認が必要なため今回は保留。                                  |
| minimatch     | 10.2.6 → 11.0.1     | moderate 1                        | root → @tanstack/eslint-config → eslint-plugin-import-x。glob処理のDoS。lint用途で、メジャー更新による設定・動作互換性の確認を要するため今回は保留。                                               |

修正版が導入済みローカルストアにあることは確認できず、この実行環境ではネットワーク利用が制限される。
ロックだけを書き換えて更新済みとは扱わず、既存の再現可能な依存と完全監査証拠を維持する。
受容期間中は開発サーバー・エディタ起動機能を外部公開せず、信頼できないプロジェクト、
ファイル名、画像・SVG、通信先をこれらのツールに入力しない。これらは利用条件であって、
ネットワーク隔離やCI全体での強制を検証したものではない。

見直し期限は次のリリース判定前。親Wrangler・devtoolsの更新を優先して調べ、必要なら
修正版下限に限定したoverrideを使い、frozen install、lint、テスト、ビルド、ローカル開発機能を確認する。
全24件は `result.json` のGHSA・版・経路を追跡対象とし、更新後の完全監査で件数と対象ロックを再確認する。
本番成果物への収録、外部公開、信頼できない入力の必要性が判明した場合は、その利用前に受容判断を見直す。

### レビューと外部調査の照合

broker 証拠の `reviewResearch` round 1 を読み、各 sourceUrl に対応する保存済み
`audit-full.json` のGHSA、対象パッケージ、影響範囲、修正版を照合した。
shell-quote 1.11.0、launch-editor 2.14.2、sharp 0.35.5、minimatch 11.0.1 は一致。
undici の公式資料で確認した7.30.1は後半8件の下限に一致し、先行10件は7.29.1が下限。
したがって全18件への対応目安として7.30.1は妥当だが、「16件」は保存証拠と矛盾するため採用しない。
GHSA-698v-4r3x-3vcv の launch-editor 帰属も一致する。
外部調査は対象ロック・件数・互換性・本番バンドルを検証していないと明記しており、
出典がこれらも裏付けるとは扱わない。今回追加の外部アクセスは行っていない。

## DNS / ホスト名 / TLS

`README.md`、`docs/architecture.md`、`apps/redirect/src/index.ts` と Wrangler 設定は、
`sizuku86.com` / `www.sizuku86.com` から `https://shizuku86.com` への308転送を明記している。
Web は `home.shizuku86.com`、API は `api.shizuku86.com`。
`.env.example` はローカル用、staging Wrangler 設定はそれぞれ
`home-staging.shizuku86.com` / `api-staging.shizuku86.com` を明示する。
転送先を home に変える根拠となる設定誤りは見つからなかった。

`apps/api/src/auth.ts` の Cookie domain と `PASSKEY_RP_ID` に設定する apex domain は
サブドメイン間の認証スコープ。apex の HTTP 配信設定ではなく、変更は認証互換性に
影響するため維持する。DNS レコードを管理する IaC や apex 配信用 Worker の route は
リポジトリ内に見つからない。外部 DNS が誤っているか意図的に未配信かは未確定。

`.github/workflows/monitor.yml` は Web/API health と alternate-domain の
308/Location を確認するが、転送先 apex への接続は追跡しない。
broker の Production monitor 成功は apex の名前解決・HTTP・TLS正常性の証拠ではない。
broker の apex 応答は `fetch failed` だけで、依頼の `ENOTFOUND` 元ログや証明書検証結果は
収録されていない。もし ENOTFOUND が元ログ通りなら TLS handshake 前の失敗であり、
証明書自体が不正とは判断できない。

次の対応は DNS 管理者による apex の権威 DNS、A/AAAA/CNAME、意図する配信先の照合。
名前解決後に HTTP 応答と TLS 証明書をそれぞれ確認し、apex の役割を確定してから
監視への到達性検査追加を判断する。外部 DNS・本番設定の操作は行っていない。

## 実行した検証と残作業

今回のレビュー修正ではドキュメントのみ変更し、`pnpm test` を再実行して
17ファイル・131テスト成功（終了0）を確認した。ログは `/tmp/security-review-test.log`（PR対象外）。
監査集計スクリプトによる raw 出力と result.json の全レコード・metadataの一致、
ロックハッシュ、空のstderr、パッケージ別重大度件数も Node のassertで検証した。
対象ドキュメントのPrettier検査と `git diff --check` は成功。
以下のinstall・check・typecheck・buildは以前の作業で保存された結果であり、今回再実行したものではない。

- `pnpm install --frozen-lockfile --offline --ignore-scripts`: 終了0。
  ロック再解決なしで導入済み依存との一致を確認。lifecycle scripts は実行していない。
- `pnpm why -r better-auth @better-auth/core @better-auth/passkey @better-auth/drizzle-adapter @tanstack/react-start @tanstack/start-server-core seroval zod hono vite vitest @vitest/mocker source-map-js esbuild`:
  終了0。上表の解決版を確認。esbuild 0.18.20 はロックにも依存ツリーにも存在しない。
- 保存済み `pnpm audit:dependencies`: 終了1、監査完了・24件検出。現在のロックと証拠の一致を確認。
- `pnpm check`: 終了0。security:boundaries、format:check、lint、全アプリのtypecheck、test、buildが成功。
- `pnpm test` の独立再実行: 終了0、17ファイル・131テスト成功。
  認証設定維持、SerovalのTypedArray等の往復処理と既存攻撃回帰、Drizzle旧ローダー、
  APIルーティングと正常/不正入力、監査の不完全応答・同一GHSAの複数パッケージ集計を含む。
- `pnpm typecheck` / `pnpm build` の独立再実行: 各終了0。
  API/redirectはWranglerのdry-runによるローカルbundle、Webはclient/SSR build。
  外部へのデプロイはしていない。
- 新規・更新スクリプトのESLintとPrettier、`git diff --check`: 成功。

`security/dependency-audit/resolved-tree.txt` に更新後の依存経路を保存した。
テスト・型検査・ビルドのローカルログは同ディレクトリの `test.log`、
`typecheck.log`、`build.log`（gitignore対象のためPRには含まれず、ローカル参照専用）。
これらはOAuthの実プロバイダ接続や実DB/Passkeyのブラウザ認証成功を示すものではない。

Node 直接実行は24.22.1、pnpm は10.31.0。pnpm 内部は20.11.1として
engine warning が出るため、実行環境の差を残す。

認証・OAuth状態の署名形式が更新されるため、将来のリリースでは参加ノードを同時更新し、
保留中のログイン・リンク処理を再開始する（broker の Better Auth advisory の注意事項）。
アプリは現在 Magic Link / OAuth Proxy / social / Generic OAuth を設定していないため、
今回 OAuth を有効化したり回避設定を加えたりはしていない。

ステージングは broker に既存Web/APIの200があるだけで、更新後の動作確認ではない。
`deploy-staging.yml` は deploy・秘密情報利用・D1リセットを含むため、今回の禁止事項に
従って起動していない。許可されたリリース工程で対象版を隔離ステージングへ反映した後、
`docs/staging-security.md` と `e2e/authenticated-staging.spec.ts` に従い、
認証・Passkey・SSR/画面遷移・APIの正常/不正入力・シリアライズを検証し、
対象リビジョン、解決版、ブラウザ結果を記録することが残る。
