# 0004 コンテンツモデル

- 日付：2026-12-03
- 状態：採用

## 判断

| データ                   | 形式                   | 場所                             |
| ------------------------ | ---------------------- | -------------------------------- |
| 作品（19）               | Markdown + frontmatter | `src/content/works/{id}.md`      |
| 活動（6）                | Markdown + frontmatter | `src/content/activities/{id}.md` |
| 出来事（25）             | YAML                   | `src/content/events.yaml`        |
| 記事・発表               | YAML                   | `src/content/articles.yaml`      |
| プロフィール・技術・資格 | TypeScript             | `src/data/profile.ts`            |
| History の分類           | TypeScript             | `src/data/lanes.ts`              |

- 作品・活動の構造化項目（期間・成果・役割・技術・リンク・関連）は frontmatter、制作メモ・活動内容は本文。スキーマは `src/content.config.ts`（Astro Content Collections + zod）。
- **一つの事実は一か所に書く。**
  - History の「期間」は作品・活動の `period` から生成する。
  - About の「受賞・発表」は出来事のうち `award` を持つものから生成する。
  - 作品詳細の「経緯」は、その作品を `ref` に持つ出来事から生成する。
  - Home の代表作品・主な活動は `group: featured` と `homeOrder` から選ぶ。
- 参照（`related`、出来事の `ref`、記事の `related`）は `"works/{id}"` / `"activities/{id}"` の文字列。存在しない参照は `src/lib/content.ts` がビルド時にエラーにし、`tests/unit/content.test.ts` でも検査する。
- 日付は `"YYYY"`、`"YYYY-MM"`、`"YYYY-MM-DD"` の精度付き文字列。表示は `period.label` を優先し、`start` / `end` は並び替えと History の位置決めに使う。学期など粗い期間は `approximate: true` を付け、History で端をぼかして示す。

## 理由

- 長い文章は Markdown が書きやすく差分も読みやすい。一覧・History・About で横断的に使う項目は型付きの構造化データにして、表示ごとに書き写さない。
- v4 の `history-public.json` は期間と出来事を別保持していたが、期間は作品・活動の情報と重複するため、作品・活動側に一本化した。
- プロフィールは単一の構造化情報で、型検査の恩恵が大きいため TS にした。

## v4 原稿からの変更

- 本文中の「関連」節は frontmatter の `related` に移し、表示はテンプレートで行う。
- Works 一覧と詳細で表記が違った「音楽・音響制作」の期間は一覧の表記に揃え、History の期間は v4 の判断どおり 2025年1月（MATLAB）のみとした。
- History の出来事名のうち経歴（高校・入学・大学院）は About の学歴と同じ正式名称に揃えた。
- 学期単位の期間（2025年度前期、2023年度後期〜）は位置決めのために月を当てたが（`approximate: true`）、表示は原稿の表記のまま。
- 公開保留 5 件、統合済みの旧 ID は含めない（テストで検査）。
