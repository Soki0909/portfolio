---
title: 横川AI（劇中システム）
summary: 演劇の台詞・字幕・表情・効果音・投影画面を一つの操作で進行できる劇中システム。
group: solo
form: 個人開発
order: 1
period: { label: 2026年9〜10月, start: "2026-09", end: "2026-10" }
highlight: 7号館からの脱出の全9公演で使用
achievements: 7号館からの脱出の全9公演で使用
role: 開発のすべて（要件整理・実装・検証）、演出調整、運用手順
tech: [Node.js, Express, WebSocket, HTML, CSS, JavaScript, Web Audio API, AivisSpeech]
links:
  - { label: GitHub, url: "https://github.com/Soki0909/yokogawa_ai", kind: repo }
  - { label: システム解説, url: "https://github.com/Soki0909/yokogawa_ai/blob/master/docs/system.md", kind: doc }
  - { label: 演出紹介, url: "https://github.com/Soki0909/yokogawa_ai/blob/master/docs/showcase.md", kind: doc }
related: [activities/escape-from-building-7]
---

## 作品について

演劇と謎解きを組み合わせた公演「7号館からの脱出」で、劇中に登場するAI「横川AI」を演じるシステムです。脚本でAIシステムの映像を使う話が出て、どう実現するかを話し合うなかで、自分なら作れるのではないかと考えました。モックを作って提案したところ採用され、開発を担当することになりました。

台詞・字幕・表情・効果音・投影画面を一つの操作で進行できます。管理画面と投影画面を分け、演者や観客に見せる画面と進行の操作を独立させました。台詞などをCue単位にまとめ、音声の振幅に合わせて口を動かす演出も作りました。

## 担当したこと

一人で開発しました。要件の整理から実装・検証までを担当し、脚本・演出の担当者からフィードバックを受けて改善を繰り返しました。運用手順も整え、運用では自分のほかにもう1人が環境設定とアプリの立ち上げを担当できました。稽古用の音声確認環境と、本番時の予備構成も整えました。
