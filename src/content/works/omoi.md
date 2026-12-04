---
title: omoi
summary: 写真と文章から人物や風景を切り出し、思い出を飾れるレイヤーアートにするシステム。
group: team
form: チーム開発
order: 1
period: { label: 2026年8〜9月, start: "2026-08", end: "2026-09" }
highlight: Tornado 2026 NTTレゾナントテクノロジー賞
achievements: Tornado 2026 NTTレゾナントテクノロジー賞
role: PM、AI処理の実装、API設計、最終発表
tech: [Gemini API, EfficientSAM-Ti, ONNX Runtime, Pillow, NumPy, Pydantic]
links:
  - { label: "GitHub: Ruaku1352/omoi", url: "https://github.com/Ruaku1352/omoi", kind: repo }
  - { label: AI処理のコード, url: "https://github.com/Ruaku1352/omoi/tree/main/backend/ai", kind: repo }
---

## 作品について

複数の写真と思い出の文章から、人物・風景・物などの要素を取り出し、4層に重ねた奥行きのあるレイヤーアートにする作品です。Tornado 2026（大阪会場）で、企業のメンターの伴走を受けながら約3週間で開発しました。

## 担当したこと

PMとして、最初に作るものの範囲を決め、各担当が並行して実装できるよう共通のデータとAPIを整理しました。AI処理では、Geminiで写真から要素の候補を抽出し、EfficientSAM-Tiでマスクを生成・補正する仕組みを実装しました。最終発表も担当しました。
