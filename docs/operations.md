# 運用ガイド：内容を変える・足すとき

掲載内容を変えても、デザインと相棒（ページを一緒に見て回るキャラクター）の振る舞いがそのまま保たれるように作ってある。
ここでは、よくある変更ごとに「どこを触るか」と「何が自動で追従するか」をまとめる。設計の理由は ADR 0016。

## 基本の考え方

- **内容はデータ、表現は部品。** 作品・活動・出来事・記事は `src/content/`、プロフィールなどは `src/data/` に書く。ページは部品（`ItemCard`・`ItemDetail`・`SectionHeading` など）がデータから組み立てる。
- **相棒は、ページの構造から足場を測る。** 文字・線・画像・図を足場にするので、内容が増えても減っても、追加の設定なしで歩ける。
- **相棒の台詞は、場所の名前で引く。** ページの要素が `data-spot="キー"` で場所を名乗り、台詞は `src/data/companion.ts` にそのキーで書く。セクションの見出し（`SectionHeading`）は id がそのまま場所のキーになる。
- **崩れたら検査で止まる。** 型（`pnpm check`）・参照の検査（`pnpm build`）・公開物の検査（`pnpm verify:dist`）・E2E が、取り違えや消し忘れを見つける。

## 変更ごとの手順

### 作品・活動を足す・直す

1. `src/content/works/<id>.md`（活動は `activities/`）を書く。項目はスキーマ（`src/content.config.ts`）のとおり。事実は原稿にあるものだけ。
2. 画像があれば `src/assets/items/<works|activities>-<id>/NN.webp` に置き、`src/data/media.json` に代替テキストと出典を書く。画像がなければ、一覧は作品名の組版になる。
3. 関連（`related`）や出来事の対象は、ビルド時に参照を検査する（不整合ならビルドが失敗する）。
4. id を変えたときは、旧 URL を `src/data/legacy-redirects.ts` に足す（転送はビルド時に生成）。

自動で追従するもの：一覧・詳細・History の棒と出来事・Home の代表作品（`group: featured`）と主な実績（出来事の `highlight`）・About の「使った作品」（作品の `tech` から）・E2E の全ページ検査（`scripts/pages.mjs`）・相棒の足場と詳細ページの台詞。

### 画像を差し替える

`src/assets/items/<ref>/NN.webp` を置き換え、`src/data/media.json` の代替テキスト・出典を直す。番号の順に並ぶ。
表示の確認（スクリーンショット・a11y・幅ごとの表示）の代表ページは、画像がいちばん多い詳細ページと画像のない詳細ページを自動で選ぶ。

### 出来事・記事を足す

`src/content/` の YAML に足す。History・Home の最近の出来事・About の受賞と発表に自動で入る。Home 冒頭の主な実績に出すときは `highlight` に順番を書く。

### 作品・活動の分類を足す

1. スキーマ（`src/content.config.ts` の `group`）と、`src/lib/content.ts` の `WORK_GROUPS` / `ACTIVITY_GROUPS` に足す。
2. 一覧に見出し付きの区切りが増え、相棒の場所にもなる（キーは分類の key）。台詞を書かなくても、押すと「ここは『見出し』だよ」と言う。
3. 案内の一言を付けたければ、`src/data/companion.ts` の該当ページの `spots` にキーで足す。

### ページの中に区切りを足す

`SectionHeading` に `id` を付けて置く。その区切りが相棒の場所になる（台詞は任意。上と同じ）。
見出し以外の要素を場所にしたいとき（目次・ボタンの並びなど）は、要素に `data-spot="キー"` を付ける。

### 場所の id を変える・区切りを消す

`src/data/companion.ts` の同じキーも直す・消す。直し忘れると `pnpm verify:dist` が「場所『…』がどのページにもない」と失敗する（台詞と持ち物が黙って消えるのを防ぐ）。

### ページを足す

1. `src/pages/` に置き、`BaseLayout` の `page` にページの種類を渡す。
2. 新しい種類なら `src/data/companion.ts` の `pageLines` に項目を足す（足さないと型検査で止まる）。持ち物・着いたときの一言・場所ごとの台詞を書く。
3. ナビに出すなら `src/data/site.ts` の `nav` に足す。
4. 一覧ページ（`src/pages/` の直下）は、E2E・a11y・幅ごとの表示・スクリーンショット・相棒の検証に自動で入る（`scripts/pages.mjs`）。

## 相棒の台詞を書くときの決まり

- 口調は気さくな案内役の常体（「〜だよ」「〜してみて」）。案内する立場で、見方・使い方を補う。
- 掲載内容の事実（数値・役割・受賞など）は言わせない。言うのは、その場所の見方・使い方と、何の場所か。
- `say` は着いたときに一度だけ言う一言、`about` は押されたときの説明。どちらも省略できる。
- 持ち物（`item`）は、その場所の見出しのそばに置かれ、相棒が通りかかると拾う。

## 変えたあとの確認

```sh
pnpm format:check && pnpm check && pnpm test && pnpm build && pnpm verify:dist && pnpm test:e2e
```

表示に関わる変更では、`pnpm preview` のあとスクリーンショット（`pnpm screenshots`）の一覧をすべて見る。
相棒の振る舞いに関わる変更（ページの構造を大きく変えたときも）では、`node scripts/companion-stress.mjs` で、ついて来られなくなる場面がないかを確かめる。
`pnpm verify:dist` は、台詞を書いていない場所の一覧も出す（見出しから説明を作っている場所）。
