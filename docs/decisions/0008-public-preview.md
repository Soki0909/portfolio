# 0008 開発版を認証なしで公開する（Access の解除）

- 日付：2026-12-03
- 状態：採用（ADR 0007 の「Access で保護する」部分を置き換える）

## 判断

- https://portfolio.9me.workers.dev を、認証なしで誰でも閲覧できる状態にする（本人承認。対象 Worker の Access のみ解除）。
- **noindex は正式公開まで維持する。** 検索エンジンへの登録とアクセスの可否は別の判断。noindex はアクセス制限ではないため、公開してよい内容だけを配信する前提で運用する。
- 維持するもの：private リポジトリ、GitHub App の範囲（本リポジトリのみ）、main への自動デプロイ、CI、Preview builds と Version URLs の無効、Zero Trust（Free）自体、既存サイト・DNS・独自ドメイン。

## 公開前に確認したこと（2026-12-03）

| 観点       | 方法                                                                                                                         | 結果                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 非公開情報 | `pnpm verify:dist`（保留 ID・内部用語・メールアドレス）に、学籍番号の形式（英字1文字＋数字7桁）と noindex の有無の検査を追加 | 問題なし                                                       |
| 掲載事実   | 原稿は v4 の公開候補から移行し、事実の追加はない（ADR 0004）。件数と参照をテストで検査                                       | 問題なし。v3 で本人確認が必要とされた一人称の文は残課題（#20） |
| 素材       | Manim 動画 12 本は本人の現行公開サイト（soki0909.github.io、public）で公開済みの本人制作物                                   | 公開対象に含める                                               |
| 外部リンク | 41 件を取得                                                                                                                  | すべて到達可能。GitHub のリンク先はすべて public               |

## 公開後の確認

未認証のリクエストで、主要ページは 200、存在しない URL と公開保留の ID は 404、旧 URL は 301、動画は 200 を返す。HTML には noindex が付いている。

## 戻し方

Cloudflare ダッシュボード → Workers & Pages → `portfolio` → Access →「Protect this Worker behind Access」（All traffic、ポリシー「Cloudflare account」）。

## 追記（2026-12-11）

- リポジトリを public にした（本人の指示、#273）。過去のコミットと Issue・PR も公開される。今は外している画像が履歴に残ることを本人に伝えたうえでの判断。
- public にしたため、main にルールセット「main を守る」を付けた。削除と強制 push を禁止し、PR（squash）と CI の 3 ジョブ（検査・ビルド、E2E 1/2・2/2）の成功を必須にした。

## 追記（独自ドメインでの正式公開）

- 独自ドメイン `9me.dev`（第一候補の kume.dev は登録済みだった）を本人が Cloudflare Registrar で取得し、Worker に Custom Domain として付けた（`wrangler.jsonc` の `routes`。デプロイのたびに付け直す）。
- `site` を `https://9me.dev` に変え、`indexable: true` で noindex を外した。canonical・共有用の画像・sitemap.xml・robots.txt は `site` から作る。
- 同じページが二つの URL で見えないよう、workers.dev での配信を止めた（`workers_dev: false`）。
