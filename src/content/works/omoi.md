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

## 制作メモ

Geminiで写真から要素の候補を抽出し、EfficientSAM-Tiでマスクを生成・補正する仕組みを担当しました。写真の要素を4層に重ね、奥行きのある作品にする試作を行いました。共通データとAPIを整理し、チームで並行して開発を進めました。
