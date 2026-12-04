# 統合デザイン試作の作業記録（#19）

作業再開時は、このファイルだけで判断せず、下の「正本」を毎回読み直してから続ける（依頼書 17章）。

## 正本（必ず再取得する）

- 実装依頼書：Drive「04_Claude Code_統合デザイン試作・実装依頼書_2026-12-05」
  https://docs.google.com/document/d/1xdNZXQQsD2L9YGqrDURnte_yoSeNEr0fvFF8greKIO8/edit
- デザイン思想・意思決定の正本：Drive「03_コンセプト・デザイン方針検討」（特に 27・28 章。7〜26 章で好みの経緯）
  https://docs.google.com/document/d/1FgWCIdbfklK62sx7Lnqv66kYPr_xfXMovrtPa5UG2yw/edit
- プロジェクトフォルダ：https://drive.google.com/drive/folders/1rhR-fFI1RV9oJowKynuWOvJNZ-IG3Sxw
- 既存アイコン：Drive「眼鏡っぽいアイコン.png」（file id 1j4hVbxxnzT6Q9NARdZ-bLf3yiMypglGC、1024px、白地に黒線）
- 参考：https://cp20.dev/ （情報設計）、https://github.com/jphacks/kz_2613/blob/main/README.md （見出しの遊び心）
- リポジトリのルール：CLAUDE.md、docs/decisions/

## 状態

- ブランチ：`design/integrated-visual`（main へは本人承認までマージしない。本番に出さない）
- 親 Issue：#19。子 Issue：#47〜#58
- プレビュー：`pnpm build && pnpm preview` → http://127.0.0.1:8787

## 確定要件（依頼書・正本から。抜粋であり正本の代わりではない）

- 白黒ベース、規則的なグリッド構成が軸。単純な正方形の羅列・ドット絵にしない
- ロゴを作るなら小文字「kume」。過去のラフ 01〜04 は不採用
- 既存の眼鏡アイコンを必ずどこかに掲載（原形を尊重）
- 入口からワンタップ／Enter で本編。詳細への直接アクセスで入口を強制しない
- 情報は固定し、表現は変化させる。遊ばなくても情報が取れる
- モーション：D1（回転・形状変化）がスマート。速すぎ・ブニャン・ゴム伸縮・過度な弾性は不可。控えめすぎて分からないのも不可
- 5 軸：Impact / Clarity / Playfulness / Interactivity / Motion Quality
- 掲載情報・公開可否・情報設計は変えない

## 暫定判断（本人の最終承認ではない）

（進めながら追記）

## 進捗

- [ ] #47 デザイン基盤
- [ ] #48 ロゴ
- [ ] #49 既存アイコン
- [ ] #50 入口
- [ ] #51 ページ間遷移
- [ ] #52 共通部品
- [ ] #53 見出し
- [ ] #54 Home
- [ ] #55 Works・Activities
- [ ] #56 History
- [ ] #57 About・Articles・404
- [ ] #58 品質検証・最終報告

## ログ

- 2026-12-05 依頼書・正本（1〜29 章）を読了。既存アイコンを Drive で発見・取得。子 Issue 作成、作業記録を開始。
