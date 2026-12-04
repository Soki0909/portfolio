# 技術判断の記録（ADR）

可逆な判断は本人に逐一確認せず、理由をここに残して進める。判断を変えるときは新しい記録を追加し、古い記録の「状態」を更新する。

| No.                                      | 判断                                                             | 状態               |
| ---------------------------------------- | ---------------------------------------------------------------- | ------------------ |
| [0001](0001-astro-static.md)             | Astro の静的出力 + TypeScript + 標準 CSS                         | 採用               |
| [0002](0002-hosting-and-ci.md)           | Cloudflare Workers Static Assets、Workers Builds、GitHub Actions | 採用               |
| [0003](0003-urls.md)                     | URL 設計と旧 URL の移行                                          | 採用               |
| [0004](0004-content-model.md)            | コンテンツモデル                                                 | 採用               |
| [0005](0005-information-architecture.md) | 情報設計：v4 原稿からの改善                                      | 一部更新（0009）   |
| [0006](0006-history.md)                  | History の設計                                                   | 採用（0009で追加） |
| [0007](0007-cloudflare-deploy.md)        | Workers Builds の初回設定と Access による保護                    | 一部置換（0008）   |
| [0008](0008-public-preview.md)           | 開発版を認証なしで公開する                                       | 採用               |
| [0009](0009-ia-refinement.md)            | 情報設計の改善（cp20.dev との比較に基づく）                      | 採用               |
| [0010](0010-content-review.md)           | 掲載内容と分類の見直し（事実の正確さ・歩み・分類）               | 採用               |
| [0011](0011-visual-and-motion.md)        | ビジュアル・インタラクション・モーションの統合設計               | 一部置換（0012）   |
| [0012](0012-visual-v2.md)                | デザイン第2版（初版の評価を受けた作り直し）                      | 提案（確認待ち）   |
