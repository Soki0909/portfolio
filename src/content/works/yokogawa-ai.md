---
title: 横川AI（劇中システム）
summary: 演劇の台詞・字幕・表情・効果音・投影画面を一つの操作で進行できる劇中システム。
group: team
form: 共同開発
order: 5
period: { label: 2026年9〜10月, start: "2026-09", end: "2026-10" }
highlight: 7号館からの脱出の全9公演で使用
achievements: 7号館からの脱出の全9公演で使用
role: 共同開発：要件整理、実装・検証、演出調整、運用手順
tech: [Node.js, Express, WebSocket, HTML, CSS, JavaScript, Web Audio API, AivisSpeech]
links:
  - { label: "GitHub: Soki0909/yokogawa_ai", url: "https://github.com/Soki0909/yokogawa_ai", kind: repo }
  - { label: システム解説, url: "https://github.com/Soki0909/yokogawa_ai/blob/master/docs/system.md", kind: doc }
  - { label: 演出紹介, url: "https://github.com/Soki0909/yokogawa_ai/blob/master/docs/showcase.md", kind: doc }
related: [activities/escape-from-building-7]
---

## 制作メモ

管理画面と投影画面を分け、演者や観客に見せる画面と進行操作を独立させました。台詞などをCue単位にまとめ、音声の振幅に合わせて口を動かす演出も作りました。稽古用の音声確認環境と本番時の予備構成を整えました。
