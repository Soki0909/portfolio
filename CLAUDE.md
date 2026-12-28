# CLAUDE.md

久米 蒼輝（KUME Soki）のエンジニア向けポートフォリオ。完全新規開発。https://9me.dev で公開中。白黒ワイヤーフレーム（情報配置・文章量・遷移の検証）から始め、デザインとインタラクションを加えて育てている。

全体計画は Issue #1。主要な技術判断と理由は `docs/decisions/`。内容を変える・足すときの手順、手元で動かすコマンド、配信の設定は `docs/operations.md`。記事・作品・活動・受賞が増えたときは、同じファイルの「掲載内容を更新するときの確認表」に沿って直す（スキル `content-update`）。README は外部の人向けの紹介（セットアップ手順は書かない）。

## プロジェクトの思想

- エンジニアとしての作品、技術、本人の担当や成果、考え方を主役にする。
- **AI エージェントを使って作った部分も、本人の担当として書く**（2026-12-28 本人の方針）。「実装は AI が担当、本人は決めただけ」のように分けたり、担当から外したりしない。個人開発では担当を分けて書かず、`role` は「個人開発」とする。チーム開発でほかのメンバーが担当した部分は、これまでどおり本人の担当に含めない。
- 情報構造と導線は、参考にしたポートフォリオサイトを手本にする（参考先の名前・URL はリポジトリに書かない）。表現・文言はコピーしない。
- 文章は必要十分に。メタ的な表現（「本ページでは〜」等）や冗長な説明を書かない。
- イベント運営などの活動は独立して扱う。教職課程・学修などエンジニアに直接関係しない経験は大きな括りにまとめる。
- **情報は固定し、表現は変化させる。** 将来の遊び心・インタラクションは、文章・見出し・情報の順序・導線・基本配置を変えない範囲で加える。閲覧者が情報を得るために遊ぶ必要はない。
- 目指す印象：スマート・知的・洗練と遊び心の両立。開いた瞬間の印象、明快さ、閲覧者の行動に反応する変化。
- 入口（`/`）はワンタップで本編（`/home`）へ。詳細ページへの直接アクセスでは入口を強制しない。
- History は作品と活動を時系列で横断する追加の閲覧軸。詳細の内容をコピーせず、同じデータから生成する。
- 軽量性、快適さ、保守性を重視する。主要情報は JS なしで閲覧できること。

## 掲載ルール（厳守）

- 掲載内容の正本は Drive「07_エンジニア中心の掲載範囲_v4」の `pages/`、`works/`、`activities/`、`history-public.json`。実装後は本リポジトリの `src/content/` と `src/data/` が実行時の正本。
- v4 の `pending/`（公開保留 5 件）、`internal/`、監査記録、非公開 Vault の内容は**リポジトリにもビルドにも含めない**。本人の Obsidian Vault（`Soki0909/obsidian-vault`）は掲載候補を探す参照にしてよいが、載せるのは本人が公開してよいと確かめた事実だけ。サイトを更新したら Vault も更新する（`docs/operations.md`「Obsidian Vault との同期」）。
- 事実を創作しない。数値・役割・受賞は原稿にあるものだけを使う。不足は推測で補わず報告する。
- 個人情報（住所・電話・学籍番号・メールアドレス等）は掲載しない。
- `pnpm verify:dist` が公開禁止語・保留 ID・メールアドレス・内部リンク切れを検査する。禁止語を増やすときは `scripts/verify-dist.mjs` に追加する。

## 技術構成

- Astro 7（静的出力）+ TypeScript（strictest）+ 標準 CSS。UI フレームワークは未導入（必要性が出たら島として追加）。
- コンテンツ：Astro Content Collections。作品・活動は Markdown + frontmatter、出来事・記事は YAML、プロフィールは TS。スキーマは `src/content.config.ts`。
  - リンクには種類 `kind`（site / download / video / repo / article / doc / info）を付ける。主リンクの選択に使う。
  - 作品の開発形態 `form` は原稿に根拠があるときだけ書く。ハッカソンで作ったものは「ハッカソンでのチーム開発」（札は HACKATHON）、ハッカソンの出来事は `hackathon: true`（主な実績で大会名の前に示す。#221）。担当（`role`）・成果を創作しない。
  - Home 冒頭の「主な実績」は出来事の `highlight`（順番）で選ぶ。
- 参照整合性（関連 ID、出来事の対象）は `src/lib/` でビルド時に検査し、不整合ならビルドが失敗する。
- フォント：和文見出しの Noto Sans JP 700 は、ビルド時に見出しの文字だけへ絞った 1 ファイルを作る（`integrations/heading-font.ts`、ADR 0017）。`/_astro/*` は `public/_headers` で 1 年キャッシュ。
- スタイル：`src/styles/tokens.css` のデザイントークン（CSS カスタムプロパティ）を全体で参照する。色・余白・文字を直接書かない。
- 名前は `kume`（`src/data/site.ts`）。本名は About にだけ書く（`pnpm verify:dist` が検査）。タイトルは「ページ名 — kume」、入口は「kume — Portfolio」。共有用の画像（OGP）はビルド後に `integrations/og-images.ts` が作る（ADR 0018）。絶対 URL は `astro.config.mjs` の `site`。
- 配信：Cloudflare Workers Static Assets（`wrangler.jsonc`、assets のみ）。CSP などのセキュリティヘッダーは、ビルド後に `integrations/security-headers.ts` がインラインスクリプトのハッシュを集めて `dist/_headers` に書く（ADR 0020）。`on〜` 属性のイベントハンドラーは書かない。デプロイは Workers Builds（Git 連携）。GitHub Actions はデプロイしない。
- URL：末尾スラッシュなし（`build.format: "file"`）。旧 URL の転送は `_redirects` をビルド時に生成。

## ディレクトリ

```
src/
  content/            作品・活動（Markdown）、出来事・記事（YAML）  ← 掲載内容の正本
  content.config.ts   スキーマ
  data/               プロフィール、サイト設定、History の分類、旧 URL の転送表
  lib/                読み込み・参照検査（content.ts）、日付（dates.ts）、History 生成（history.ts）
  components/         共通部品（PageHeader / SectionHeading / ItemCard / ItemDetail など）
  layouts/            BaseLayout（head・ヘッダー・フッター）
  pages/              ルーティング（index=入口、home、works、activities、about、articles、history、404）
  scripts/            クライアント JS：site.ts（見出しの線・ロゴと眼鏡の組み上がり）、entrance.ts（入口）、
                      transitions.inline.js（ページ間遷移。head に直接埋め込む）、history.ts（History）、
                      companion.ts（相棒）、companion-viz.ts・companion-viz-model.ts・companion-viz-panel.ts（相棒の経路探索の可視化：描画・表示用の状態・操作部。docs/design/route-viz.md）
  styles/             tokens.css（デザイントークン）、global.css
integrations/         ビルド後に dist/_redirects を生成、見出しのフォントを作る
scripts/verify-dist.mjs  公開物の安全検査（相棒の場所の参照も）
scripts/pages.mjs        ページの一覧と表示確認の代表ページ（src/pages とコンテンツから）
scripts/readme/          README の見出しと図（pnpm readme で docs/readme/ へ書き出す。考え方は docs/readme/README.md）
tests/unit/           Vitest（日付、History 生成、原稿の件数・参照）
tests/e2e/            Playwright（全ページ、遷移、404・転送、History、axe）。ページの一覧は scripts/pages.mjs
docs/decisions/       ADR
```

## デザイン・インタラクションを加えるときの拡張点（#19）

- 色・文字・余白は `src/styles/tokens.css` を差し替える。
- 見出しの遊び心は `PageHeader` / `SectionHeading` に集約して加える（全ページの h1/h2 がここを通る）。キャラクター等は装飾として `aria-hidden` のインライン SVG + CSS。
- 入口の演出は `src/pages/index.astro` と `scripts/entrance.ts` に加える。中央の Open（JS なしでも押せるリンク）と Enter で `/home` へ進み、ほかの場所を押すと部品が飛び出す（遷移しない。配色は変えない。右上の配色ボタンで切り替えた配色は本編にも引き継ぐ。ADR 0019）。直接アクセスで入口を強制しないことは維持する。ロゴがヘッダーへ移る動きは View Transitions の `entrance` 型と共有名 `kume-logo`（`global.css`、`transitions.inline.js`）。
- 作品カードの反応は `ItemCard`。ホバーの表現は `@media (hover: hover)` の中に書き、タッチでは押した跡を残さない。
- History は年ごとの章（12 か月の目盛りに作品・活動の棒、棒の上の印、出来事の一覧）。組み立ては `src/lib/history.ts`、表示は `history.astro`、絞り込み（ポップアップ、`?show=&from=&to=`）は `scripts/history.ts`。
- ヘッダーは `SiteHeader`。ロゴは Home へ戻り、ナビに Home は置かない（#224）。入口（`/`）へはメニューの「最初のページへ」とフッターの大きなロゴから戻る。スマホ幅（〜40rem）ではナビをメニューボタンにまとめ、popover で開く（JS なし。#181）。メニューにはページ（日本語の副題つき）・外部アカウント・入口へのリンクを入れる。ナビの順番と副題は `src/data/site.ts` の `nav`。
- 時期と開発形態の札は `PeriodStamp`、受賞のトロフィーは `Trophy`（部品で組む）、外部サービスのアイコンは `SocialLinks`（`data/brand-icons.ts`）。
- 作品・活動の画像は `src/assets/items/<ref>/NN.webp` に置き、`src/data/media.json` に代替テキストと出典を書く（`ItemCover`・`ItemDetail` が読む。画像の下の説明と出典は出さない。出典は記録として残す）。画像のない作品は一覧で作品名の組版、詳細では画像を出さない。
- 動きは transform / opacity 中心、`prefers-reduced-motion` を尊重し、情報の順序と配置は変えない。
- 動きの時間とイージングは `tokens.css` の `--dur-*` / `--ease-*` だけを使う。弾み（オーバーシュート）は使わない。
- ロゴは `Logo`（正方形グリッドの字形）、眼鏡は `Glasses`。意味のない幾何学装飾・飾りの通し番号・装飾的な英字ラベルは置かない。
- 相棒（ページを一緒に見て回るキャラクター。サイト上の呼び名は「キャラクター」で、「相棒」は開発での呼び名。#264）は `Companion`、振る舞いは `scripts/companion.ts`（ADR 0015）。ページの要素を足場にし、スクロールと遷移についてくる。立ち止まるのは目指す点（空いた区間の端）だけで、移動は放物線の跳躍と跳び板。掴んで運べ、場所ごとに置いてある持ち物を拾う。勢いをつけて放すと投げられ、画面の端（内容の外の余白まで）で跳ね返り、着いた足場の上を滑る。下に足場のない所では、そっと放すとその場に、投げたときは勢いが落ち着いてから落ちていく先に足場を組み、足場のある所へ跳んで戻る。どの場合も瞬間移動しない（#363）。入口にもいて、入口では眠らず 1.5 秒ずつ止まりながら、今の足場から 1 回の跳躍で届く足場へ移り歩く（部品の縁から落ちない。#360）。見出しの静止版 `Buddy`（`PageHeader` の `buddy`）は現れる位置の目印で、JS なし・動きを減らす設定のときに見える。足場の線が擬似要素のときは `data-perch="bottom"` を付ける。台詞（気さくな案内役の常体。その場所の見方・使い方の補足と、押したときの場所の説明）・持ち物・性格は `src/data/companion.ts`（掲載内容の事実は言わせない）。話す順番は、サイトの説明 → 掴んで運べること（一度掴まれたら言わない）→ たわいもないこと（#280）。ページは `BaseLayout` の `page` で種類を名乗り、場所は要素の `data-spot`（`SectionHeading` は id）で名乗る。台詞はその名前で引き、書いた場所がページにないと `pnpm verify:dist` が失敗する（ADR 0016）。`?buddy-debug` で測った足場と状態を確認できる。ヘッダーと入口の `CharacterSwitch` で表示・非表示を切り替えられる（配色の切り替えと同じ形。消すと html に `data-character="off"`、`scripts/character.ts`・`character.inline.js`）。作品のキャラクター（Re:Cooplay の「わんぴー」、Screact の YouRay。作品の案内役）は作り込みが済むまで main から外し、実装はブランチ `guests` に置いている（Issue #120）。フッターの切り替えで、見に来た人も経路探索の可視化（`scripts/companion-viz.ts`）を見られる。振る舞いを変えたら `pnpm build` → `pnpm preview` のあと `node scripts/companion-stress.mjs`（`--widths` `--pages` `--quick` `--no-tour` `--tour-only`。メモリが少ないときは分けて実行）で、ついて来られなくなる場面がないかを確かめる。ゆっくりのスクロールでの追従と行き過ぎは `node scripts/companion-follow.mjs`（#217）。

## コマンド

```sh
pnpm dev            # 開発サーバー http://localhost:4321
pnpm build          # dist/ を生成
pnpm preview        # wrangler dev で本番相当に配信 http://127.0.0.1:8787
pnpm check          # 型検査（astro check）
pnpm test           # 単体テスト（Vitest）
pnpm verify:dist    # 公開物の安全検査（build 後）
pnpm verify         # 以下の確認をまとめて（整形・型・単体は並列 → build → verify:dist → E2E）。--no-e2e、-- の後ろは Playwright へ
pnpm test:e2e       # E2E（build 後。wrangler dev を自動起動）
pnpm format         # 整形
```

変更後は `pnpm verify`（`pnpm format:check && pnpm check && pnpm test && pnpm build && pnpm verify:dist && pnpm test:e2e` と同じ確認を、並列にできるものは並列に）が通ることを確認する。

テストを待つ時間を減らす（#101）：

- 作業の途中は、関係する E2E だけを走らせる（`pnpm build` のあと `pnpm test:e2e -g "相棒"`、`pnpm test:e2e tests/e2e/history.spec.ts` など）。全体は PR を出す前に 1 回。
- E2E のワーカーは Playwright の既定（手元の 16 スレッドでは 8）のままにする。12・16 に増やすと wrangler dev と描画が詰まって遅くなり、落ちるテストも出た。
- E2E を走らせているあいだに、コードのレビューやスクリーンショットの目視をサブエージェントに並行して任せる。相棒の確認（`companion-stress`）とスクリーンショットは時間に敏感なので、E2E と同時には走らせない。
- CI は「検査・ビルド」と「E2E（2 分割）」の 3 つのジョブが並列に走る。画像の最適化の結果（`node_modules/.astro/assets`）と Playwright のブラウザはキャッシュする。

## 作業ルール

- Issue → ブランチ → PR → CI の流れで進める。PR 本文に `Closes #n` を書く。
- main への直接 push はしない（ルールセットで禁止。PR と CI の成功が必須）。CI が通った PR は squash マージしてよい（2026-12-03 本人承認、本プロジェクトの開発作業に限る）。
- Cloudflare・ドメイン・課金・外部公開の設定は本人が行う（Issue #20）。
- 依存は完全一致でバージョン固定。公開から日が浅い版は避ける（pnpm の minimumReleaseAge）。
- `@astrojs/check` は TypeScript 6 系までの対応のため、TypeScript 7 へは対応後に上げる。
- 依存と Actions の更新は Dependabot が週次で PR を出す。CI が通れば取り込む。
- 表示の検証は PC の実ブラウザ（Claude in Chrome 等）を使わず、Playwright のヘッドレスブラウザで行う。画面幅は E2E の desktop・mobile プロジェクトに加え、`tests/e2e/responsive.spec.ts` で 280〜1920px を確認する。全ページ × 280〜3840px の 30 幅のはみ出しは `node scripts/responsive-scan.mjs`（build・preview のあと。#221）。新しいページや幅に依存する部品を追加したら、ここに含める。本番の確認も新しいブラウザコンテキスト（Cookie なし）のスクリプトで行う。
- 表示に関わる変更では、スクリーンショットでの目視確認を必ず行う。`pnpm build` → `pnpm preview` のあと `pnpm screenshots`（既定 375・768・1280px × 主要ページ。`--pages` `--widths` `--base` `--out` で指定可。再生成で消すのは、ツールが前回書いたファイルだけ）を実行し、`screenshots/sheets/` の一覧画像をすべて見て、はみ出し・重なり・不自然な折り返し・情報の重複がないかを確かめる。自動テストは目視の代わりにならない。
- 和文の改行（#268）：ビルドの最後に `integrations/budoux.ts` が全ページの日本語へ文節の区切り（`<wbr>`、BudouX）を入れ、CSS は `word-break: keep-all` と `overflow-wrap: break-word`（`anywhere` は欄の最小幅を縮め、Safari で文節の途中で折れるので使わない）。長い文節の語の境目、欧文と和文・閉じ括弧と助詞・「／」の前のつなぎ（WORD JOINER）、1〜2 字だけの最後の行の防止もここで行う。開発サーバーには掛からないので、改行は `pnpm build` → `pnpm preview` で確かめる。文言や改行に関わる CSS を変えたら `pnpm line-breaks`（全ページ × 280〜1920px の 18 幅。`--browser webkit` で Safari 相当、`--android` でつないだ Android の Chrome。`--pages` `--widths` `--base`）で、文節の途中・欧文の途中・行頭の禁則・短い最後の行が 0 件であることを確かめる。
- Git Bash では `pnpm screenshots` のパス引数（`/home` など）が Windows パスに変換される。`MSYS_NO_PATHCONV=1 node scripts/screenshots.mjs --pages /home,/works` のように直接実行する。
- E2E は `wrangler dev`（ポート 8787）に対して実行する。手元で既に起動していれば再利用する。CI だけで落ちる場合は、ポインター位置やタイミングの差を疑う（History の強調で実例あり）。

## 現在の状態（2026-12-12）

- 白黒ワイヤーフレーム版が完成（Issue #1）。全 34 ページ、History の絞り込み・強調、旧 URL の転送。
- 参考サイトとの比較に基づく情報設計の改善（#31、ADR 0009）：Home 冒頭の主な実績、カードの開発形態・担当・直接リンク、詳細冒頭の主リンク、About の技術と作品の対応、History の表示範囲（月単位）。
- 掲載内容と分類の見直し（#43、ADR 0010）：受賞名を主催者の表記に統一、「開発の歩み」と状態（現在）、関連の基準、4D@HOME Android の統合、授業での制作の分類、History の点のタップ表示。
- 配信：https://9me.dev （正式公開・検索エンジンに登録。main へのマージで自動デプロイ。workers.dev は止めた。ADR 0007・0008）。main に入れたものはすぐ公開されるので、公開してよい内容だけをマージする。
- 本人確認の反映（#45）：THE HACK キックオフ 7/5、4DX@HOME は 2026年3月から保守・運用、Hack Day の賞名は「HackDay Audience Award」、CNN の演習と音響ミックスは掲載しない、Screact のリポジトリは非公開のため載せない。
- ビジュアル・インタラクション（#19）：初版の評価を受けて第2版（#60）、第3版（#70）、第4版（#77）、相棒（#78〜#80）と作り直し、本人の実機確認を経て main へマージ（2026-12-05、PR #59。ADR 0011〜0015、`docs/design/worklog.md`）。
- 作品・活動の画像は、本人が監査して差し替える予定（#88）。1 作品 4 枚まで（サムネイル 1 枚とほか 3 枚、#125・#127）。一覧のサムネイルは最初から色付き。
- 本人の確認の反映（2026-12-06〜07）：ヘッダー左上はロゴのみ、時期の札は月・日の単位付き（#127）、About「開発で大切にしていること」は 1 列（#129）、ポートフォリオは このサイト（`/works/portfolio`）と旧サイト（`/works/old-portfolio`）に分けた（#131・#133）、ファビコンは眼鏡（#139）。作品のキャラクターは main から外しブランチ `guests`（#120）。
- #140 の監査の反映（2026-12-07）：和文の改行位置（`Phrase`、#155）、受賞と展示・発表の印の区別（出来事の `showcase`、#157）、Manim の動画のポスター（#158）、表示の細部（外部リンクの `layout="list"` など、#159）、文言・区切りの統一（#160）、詳細ページの幅（文章は `--width-prose`、節はページ幅いっぱい、#156）。コード監査（#108）は PR #142 でマージ済み。
- 公開前の確認（#20）は完了し、2026-12-12 に https://9me.dev で正式公開（出来事「新ポートフォリオを公開」）。旧サイト（soki0909.github.io）は 2026年3月時点の見た目に戻し、移行の案内を付けて残している。
- 2026-12-12、紹介記事「新しくポートフォリオを作りました！」（Zenn）を Articles・ポートフォリオサイトの詳細・History に掲載。掲載内容の更新の確認表を `docs/operations.md` にまとめた（#305）。
- 本人の確認待ち：画像の差し替え（#152）、学生ステーションの写真の使用許可（#270）。

## 参照資料（Google Drive、非公開）

- プロジェクト全体：https://drive.google.com/drive/folders/1rhR-fFI1RV9oJowKynuWOvJNZ-IG3Sxw
- 掲載内容・ページ構成 v4（最新）：https://drive.google.com/drive/folders/1930MQkIps6SfcWQBRtprqAf45ttr42e1
- デザイン思想：https://docs.google.com/document/d/1FgWCIdbfklK62sx7Lnqv66kYPr_xfXMovrtPa5UG2yw/edit
- 技術選定・引継ぎ：https://drive.google.com/drive/folders/1hSRHD8hnew_iTmBTzT3EU2CJufNMyAxI （11・12・13 が最新）
- 情報設計の参考：Drive の資料を参照 ／ 遊び心の参考：https://github.com/jphacks/kz_2613/blob/main/README.md

古い資料と新しい資料が矛盾する場合は新しい意思決定を優先する。
