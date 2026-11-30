# seroval 依存関係監査の調査記録

2026-11-03 再検証。AGENTS.md はリポジトリ内と上位ディレクトリに見つからなかった。
作業開始時の git status は clean。今回の変更はセキュリティ回帰テストの追加と
古い調査記録の更新である。commit、push、デプロイ、秘密情報へのアクセスは行っていない。

## 現在の依存解決

`package.json` は pnpm 10.31.0、Node >=24 <25 を指定し、
`pnpm-workspace.yaml` は `apps/*` を含む。API/Web に seroval の直接依存はない。
作業開始時点で `pnpm.overrides.seroval` と `pnpm-lock.yaml` は既に1.6.11。
今回も同じ設定を維持し、不要な親依存の更新は行わない。

| 実際の依存経路                                                                   | 作業前 | 作業後 |
| -------------------------------------------------------------------------------- | ------ | ------ |
| API → better-auth 1.7.7 → solid-js 1.9.15 → seroval                              | 1.6.11 | 1.6.11 |
| Web → @tanstack/react-router 1.170.38 → @tanstack/router-core 1.171.32 → seroval | 1.6.11 | 1.6.11 |

`pnpm why -r seroval` でインストール済みグラフを照合し、seroval は1版のみと確認。
TanStack Start が参照する router-core 1.171.39、Web の Better Auth、Devtools、
seroval-plugins 1.5.6/1.6.7 も同じ1.6.11を参照する。
Better Auth の Solid は optional peer で、この workspace では解決されている。
Solid の元の要求範囲 `~1.5.4` を超えるため、全体 override を維持する。
通常データの互換性は両consumerの実際の解決先で検証する。

旧記録には1.5.6/1.6.7から1.6.10への更新が記載されていたが、それは今回の
作業開始時点の状態ではない。今回は脆弱版からの更新として扱わない。
アプリ src に seroval の直接利用はなく、API 認証は `better-auth/minimal` を使う。
依存ツリーだけで API の Solid SSR 経由の攻撃到達可能性は断定できない。

## アドバイザリと固定の根拠

提供されたホスト側証拠（2026-11-03T09:49:35Z）の GitHub Advisory API 本文は、
以下の影響範囲と修正版を裏付けている。

- [GHSA-9wx9-5pv9-3349](https://github.com/advisories/GHSA-9wx9-5pv9-3349): 当該1.x系列は >=1.5.5 <1.6.10、修正版1.6.10。RegExp source の script 注入。
- [GHSA-97r2-qh9m-474h](https://github.com/advisories/GHSA-97r2-qh9m-474h): <=1.6.7、修正版1.6.8。配列要素リストとシーケンス境界値によるDoS。
- [GHSA-wp97-x4hv-qvhp](https://github.com/advisories/GHSA-wp97-x4hv-qvhp): >=1.4.1 <=1.6.7、修正版1.6.8。配列ノード長によるDoS。
- [GHSA-7rv5-mrxv-xcr9](https://github.com/advisories/GHSA-7rv5-mrxv-xcr9): <=1.6.7、修正版1.6.8。非同期イテレーター復元時の攻撃者指定 callable 呼び出し。

同じ証拠の research は、追加の
[GHSA-f86p-h4j2-7qgj](https://github.com/advisories/GHSA-f86p-h4j2-7qgj)
について >=1.6.0 <1.6.11、修正版1.6.11と報告している。
依頼の最低版1.6.11はこれらの修正版を満たす。
完全固定は将来のパッチを自動適用しないため、次の Router/Start、Better Auth、
Solid 更新時または2026-11-30までに固定の削除・更新を再評価する。
親の要求範囲と全解決先を確認し、変更後はこの回帰テストを再実行する。

## 回帰テスト

`scripts/seroval.test.mjs` は、Web の router-core と API の Solid から
createRequire で実際の seroval を解決する。直接追加した別依存の試験ではない。

両経路で以下を検証する（合計22件）。

- 解決版が >=1.6.11。
- JavaScript/JSON の通常データ往復。共有参照、日本語、Date、Set、Map、
  undefined、null、boolean、RegExp、TypedArray を保持する。
- serialize と compileJSON の RegExp 出力に script 終端が現れず、
  名前付きグループ・後読み・flags を保持する。
- fromJSON/fromCrossJSON が配列風オブジェクトと不正なシーケンス終端を
  SerovalMalformedNodeError を原因とする例外で拒否する。
- 両デコーダーがプラグインの callable を非同期イテレーターのソースとして
  拒否し、on を呼び出さない。
- TypedArray の own constructor に入れたコードを出力せず、通常の配列を復元する。

DoS の配列長は32に制限し、シーケンスを無限に消費しない。
大規模な負荷試験や公開環境への攻撃入力送信は行わない。

## ステージングの証拠と残作業

ホスト側証拠の pnpm audit 相当出力は終了コード0、全重大度の指摘0件
（依存395件）。ただし、この出力には対象リビジョンやステージング配置物の
依存版の対応付けがなく、稼働中のステージング依存監査と断定できない。
同じ証拠の読み取り専用確認では次が確認できる。

- https://home-staging.shizuku86.com : HTTP 200。
- https://api-staging.shizuku86.com/api/v1/health : HTTP 200。

これは到達性の確認であり、認証成功、SSR/hydration、画面遷移の試験ではない。
証拠には過去の Staging gate 成功もあるが今回の変更を検証したものではない。
シェルの外部ネットワーク禁止と、デプロイ・秘密情報アクセス禁止のため、
今回のステージング認証・ルーター検証は未実施。成功として扱わない。
既存の deploy-staging workflow はデプロイと秘密情報利用、D1初期化を伴うため起動しない。

次の許可された運用工程で、ステージング配置リビジョンとビルド時の依存グラフを
対応付けて監査結果を保存する。そのうえで `docs/staging-security.md` に従い、
既存 `e2e/authenticated-staging.spec.ts` の認証・非公開データ表示と
`e2e/navigation.spec.ts` のルーター遷移を確認する。後者はセッション/APIを
モックするため、実認証の確認には前者が必要。今回デプロイは行わない。

## 今回のローカル実行結果

- `pnpm install --frozen-lockfile --ignore-scripts --offline`: 成功。
  ロックは最新で再解決なし。マニフェスト、ロック、導入済みグラフの整合を確認。
- `pnpm why -r seroval`: 成功、1.6.11のみ。
- `pnpm exec vitest run scripts/seroval.test.mjs`: 22件成功。
- `pnpm check`: 成功。security boundaries、全体format、lint、全アプリ型検査、
  17ファイル147テスト、全アプリbuildが成功。API/redirect は Wrangler dry-run、
  Web は Vite build でありデプロイはしていない。
- 最後の変更ファイルへの ESLint/Prettier と `git diff --check`: 成功。

Node直接実行は24.22.1。pnpm起動時は20.11.1と表示され、指定engineとの差異を
警告する。チェックは成功したが、正式なCIでは `.node-version` のNode 24を使う。
