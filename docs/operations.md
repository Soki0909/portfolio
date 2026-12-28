# 運用ガイド：内容を変える・足すとき

掲載内容を変えても、デザインと相棒（ページを一緒に見て回るキャラクター）の振る舞いがそのまま保たれるように作ってある。
ここでは、よくある変更ごとに「どこを触るか」と「何が自動で追従するか」をまとめる。設計の理由は ADR 0016。
手元で動かすためのコマンドと、配信の設定は末尾にまとめる。

## 基本の考え方

- **内容はデータ、表現は部品。** 作品・活動・出来事・記事は `src/content/`、プロフィールなどは `src/data/` に書く。ページは部品（`ItemCard`・`ItemDetail`・`SectionHeading` など）がデータから組み立てる。
- **相棒は、ページの構造から足場を測る。** 文字・線・画像・図を足場にするので、内容が増えても減っても、追加の設定なしで歩ける。
- **相棒の台詞は、場所の名前で引く。** ページの要素が `data-spot="キー"` で場所を名乗り、台詞は `src/data/companion.ts` にそのキーで書く。セクションの見出し（`SectionHeading`）は id がそのまま場所のキーになる。
- **崩れたら検査で止まる。** 型（`pnpm check`）・参照の検査（`pnpm build`）・公開物の検査（`pnpm verify:dist`）・E2E が、取り違えや消し忘れを見つける。

## 掲載内容を更新するときの確認表

記事を書いた・作品や活動が増えた・賞を取ったなど、掲載内容が増えたときに、どこを直し、何を確かめるかの一覧。Claude Code ではスキル `content-update`（`.claude/skills/content-update/`）がこの表に沿って進める。

### 共通の決まり

- 事実は本人の原稿・本人の発言・公開されたページ（記事・大会の結果など）にあるものだけを使う。数値・役割・賞の名前を推測で補わない。足りないものは本人に聞く（まとめて Issue にする）。
- AI エージェントを使って作った部分も、本人の担当として書く。AI との分担は書かず、個人開発の `role` は「個人開発」とする（CLAUDE.md「プロジェクトの思想」）。チームのほかのメンバーが担当した部分は、本人の担当に含めない。
- 記事・大会のページからは、題名・日付・掲載先・URL などの確かめられる事実を取る。本文は写さない。
- 文章（作品の説明、出来事の見出しなど）は短く書き、`yomiyasu` で推敲する。詳しい考え方は記事に任せ、詳細ページは端的にする。
- 個人情報・v4 の保留と非公開の内容は入れない（`pnpm verify:dist` が検査する）。

### 何が増えたかごとに直す場所

| 増えたもの                    | 直す場所                                                                                                                                                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 記事（Zenn・note など）・発表 | `src/content/articles.yaml` に 1 件（`kind`・`title` は記事の題名そのまま・`date`・`venue`・`url`・`related`）。関係する作品・活動の `links` に `kind: article` のリンク。公開を History に出すなら `events.yaml` に出来事（`lane: output`、`ref` は作品・活動）               |
| 作品                          | `src/content/works/<id>.md`（スキーマどおり。`form`・`role`・成果は根拠があるときだけ）。画像は `src/assets/items/works-<id>/` と `src/data/media.json`。始めた・公開した・賞を取ったなどは `events.yaml` に出来事                                                             |
| 活動                          | `src/content/activities/<id>.md`。あとは作品と同じ                                                                                                                                                                                                                             |
| 受賞・展示・発表              | `events.yaml` に出来事（`lane: award`、正式な賞の名前は `award`。賞でない展示・決勝進出は `showcase: true`）。作品の `achievements`・`highlight`。Home の主な実績に出すなら `highlight` に順番と、`contest`・`prize`                                                           |
| 技術                          | 作品の `tech`。新しい技術は、About に載せるなら `src/data/profile.ts` の `skills`（分類を選び、作品と同じ表記）に、載せないなら（設計の考え方・小さなライブラリなど）同じファイルの `unlistedTech` に足す。どちらにもないと単体テスト（`tests/unit/skills.test.ts`）が失敗する |

自動で入る所（直さなくてよい）：一覧・詳細・History の棒と出来事・Home の最近の出来事と記事・発表・Articles・About の受賞と発表・sitemap・共有用の画像（OGP）・E2E の全ページ検査。

### 件数を固定で書いているテスト

掲載内容が増えると、次のテストの期待値を直す必要がある（取り違えや消し忘れを見つけるため、わざと固定している）。

| 増えたもの | テスト                                                                                                               |
| ---------- | -------------------------------------------------------------------------------------------------------------------- |
| 作品・活動 | `tests/unit/content.test.ts`（作品・活動の件数）                                                                     |
| 出来事     | `tests/unit/content.test.ts`（出来事の件数）、`tests/e2e/history.spec.ts`（「全 N 件」と `toHaveCount(N)` の数か所） |
| 記事・発表 | `tests/e2e/information-architecture.spec.ts`（Home の「記事・発表」の件数。Home は全件を並べる）                     |
| 受賞       | `tests/e2e/history.spec.ts`（作品ごとの受賞の印の数）、`information-architecture.spec.ts`（主な実績の件数）          |

### 確かめること

1. `pnpm check`・`pnpm test`・`pnpm build`・`pnpm verify:dist` を通す。
2. 関係する E2E を走らせる（`pnpm test:e2e tests/e2e/history.spec.ts tests/e2e/information-architecture.spec.ts` など）。落ちたら、件数のずれか表示の崩れかを見分けて直す。テストを弱めない。
3. 増えたものが出るページ（Home・一覧・詳細・History・Articles・About のうち該当するもの）のスクリーンショットを 375・1280px で撮り、すべて見る。
4. PR を出す前に `pnpm verify` を 1 回通す。CLAUDE.md の「現在の状態」に書くほどの変化なら、そこも直す。
5. マージしたら、本人の Obsidian Vault（下の「Obsidian Vault との同期」）も更新する。

### Obsidian Vault との同期

本人の Obsidian Vault は、GitHub の非公開リポジトリ `Soki0909/obsidian-vault`。本人・Muse・ChatGPT が読み書きし、活動ごとのノートを `活動/`、サイトの公開内容の記録を `根拠/公開ポートフォリオ記録.md` に置いている。

- サイトを更新したら、Vault も更新する。最新の `main` を pull してから、`根拠/公開ポートフォリオ記録.md` の「2026年12月に公開した新サイト」の節（記事・発表、外部アカウント、About の文章、技術一覧など）と、該当する活動ノートを直す。新しい作品・活動は `活動/` にノートを作り（既存のノートと同じ frontmatter）、`活動台帳.md` に足す。コミットして push する。
- Vault を見てサイトを更新するときは、Vault を掲載候補を探すための参照にとどめる。載せるのは、本人が公開してよいと確かめた事実だけにする。Vault の文章は写さない。`自分/`、会話の記録、体調・生活ログ、未確認の候補、識別情報は載せない。
- `プロフィール.md` は Muse が本人の総合マスターデータから写しているので、直接は直さない。食い違いを見つけたら本人に伝える。
- 同期の決まりは Vault 側でも `Home.md` の運用ルールと `根拠/公開ポートフォリオ記録.md` の「Vault とサイトの同期」に書いてある。

## 変更ごとの手順

### 作品・活動を足す・直す

1. `src/content/works/<id>.md`（活動は `activities/`）を書く。項目はスキーマ（`src/content.config.ts`）のとおり。事実は原稿にあるものだけ。
2. 画像があれば `src/assets/items/<works|activities>-<id>/NN.webp` に置き、`src/data/media.json` に代替テキストと出典を書く（どちらもページには出さない。代替テキストは読み上げと拡大表示の画像に使い、出典は記録として残す）。画像は 1 作品 4 枚まで（サムネイル 1 枚とほか 3 枚。単体テストで検査）で、内容の重なるものは載せない。画像がなければ、一覧は作品名の組版になる。
3. 関連（`related`）や出来事の対象は、ビルド時に参照を検査する（不整合ならビルドが失敗する）。
4. id を変えたときは、旧 URL を `src/data/legacy-redirects.ts` に足す（転送はビルド時に生成）。

自動で追従するもの：一覧・詳細・History の棒と出来事・Home の代表作品（`group: featured`）と主な実績（出来事の `highlight`）・About の「使った作品」（作品の `tech` から）・E2E の全ページ検査（`scripts/pages.mjs`）・相棒の足場と詳細ページの台詞。

### 画像を差し替える

`src/assets/items/<ref>/NN.webp` を置き換え、`src/data/media.json` の代替テキスト・出典を直す。番号の順に並ぶ。
一覧のサムネイル・詳細の冒頭・ギャラリーは 16:9 の枠で出す。16:9 に近い画像（縦横比 1.6〜2.0）は枠いっぱいに切り抜き、それ以外は切らずに収める。画像ごとに `fit`（`cover` / `contain`）と `position`（切り抜きで残す位置。例 `"50% 30%"`）で指定できる。1 枚目はサムネイルになるので、16:9 で映える画像を選ぶ。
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
色に関わる変更では、`pnpm screenshots --scheme dark` でダークモードも撮って見る。色はトークン（`src/styles/tokens.css`）で書き、直接の色を書かない。明暗で変えない色（拡大表示などの後ろの幕）は `--color-scrim` を使う（ADR 0019）。
出力先（既定は `screenshots/`、`--out` で変更）のフォルダーごとは消さない。再生成で消すのは、出力先の `.screenshots.json` に記録した前回の出力だけ。記録にない同じ名前のファイルがあると、上書きせずに止まる。
相棒の振る舞いに関わる変更（ページの構造を大きく変えたときも）では、`node scripts/companion-stress.mjs` で、ついて来られなくなる場面がないかを確かめる。
`pnpm verify:dist` は、台詞を書いていない場所の一覧も出す（見出しから説明を作っている場所）。

## 内容の置き場所

| 内容                             | 場所                             |
| -------------------------------- | -------------------------------- |
| 作品                             | `src/content/works/{id}.md`      |
| 活動                             | `src/content/activities/{id}.md` |
| History の出来事・受賞           | `src/content/events.yaml`        |
| 記事・発表                       | `src/content/articles.yaml`      |
| プロフィール・技術・資格・リンク | `src/data/profile.ts`            |
| 画像の代替テキストと出典         | `src/data/media.json`            |
| キャラクターの台詞と持ち物       | `src/data/companion.ts`          |
| ナビの順番と副題                 | `src/data/site.ts`               |
| 旧 URL の転送表                  | `src/data/legacy-redirects.ts`   |

- リンクは `{ label, url, kind }`。`kind` が site / download / video / repo のものが、代表作品のカードと詳細の冒頭に直接リンクとして出る（info は「外部の情報」）。
- About の「使った作品」は、作品の `tech` と `src/data/profile.ts` の技術名から自動で対応づけられる。

## 手元で動かす

必要なもの：Node.js 24（`.node-version`）、pnpm 11（`package.json` の `packageManager`。`corepack enable` でも可）。

```sh
pnpm install
pnpm dev                 # http://localhost:4321
pnpm build
pnpm preview             # 本番と同じ配信（404・転送・末尾スラッシュの正規化） http://127.0.0.1:8787
pnpm verify              # 整形・型・単体 → build → 公開物の検査 → E2E（初回は pnpm exec playwright install chromium）
pnpm screenshots         # 目視確認用のスクリーンショット（pnpm preview の起動中に。screenshots/sheets/ に一覧）
```

スマートフォンで確かめるときは、同じ LAN 内で `pnpm dev --host` を実行し、表示された LAN の URL を開く（外部には公開されない）。

## 配信の設定（Cloudflare Workers Builds）

main へのマージで Cloudflare Workers Builds が自動でビルド・デプロイする。GitHub Actions はデプロイしない（検証のみ）。

- サイト：https://9me.dev （独自ドメイン。`wrangler.jsonc` の `routes`。ADR 0008）
- 管理画面：Cloudflare ダッシュボード → Workers & Pages → `portfolio`

| 項目              | 設定                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- |
| Git リポジトリ    | `Soki0909/portfolio`（GitHub App「Cloudflare Workers and Pages」はこのリポジトリのみ） |
| Production branch | `main`                                                                                 |
| Root directory    | `/`                                                                                    |
| Build command     | `pnpm run build`                                                                       |
| Deploy command    | `pnpm exec wrangler deploy`                                                            |
| Preview builds    | 無効（PR の検証は GitHub Actions）                                                     |
| Build variables   | なし（Node は `.node-version`、pnpm は `packageManager` から自動で選ばれる）           |
| Access            | なし（2026-12-03 に解除。ADR 0008）                                                    |

- `wrangler.jsonc` の `workers_dev` / `preview_urls` / `routes` はデプロイのたびにダッシュボードの設定を上書きする。公開 URL の有無は設定ファイルで管理する（workers.dev は止めている）。
- 経緯と理由は ADR 0007・0008。
