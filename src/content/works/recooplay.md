---
title: Re:Cooplay（リコープレイ）
summary: 一人用のPCゲームを改造せず、2〜4人で一つのキャラクターを分担操作できるシステム。
group: featured
form: チーム開発
order: 2
period: { label: 2026年10月〜, start: "2026-10", end: null }
highlight: JPHACKS 2026 審査委員特別賞・DMM.com賞
achievements: JPHACKS 2026 Hack Day Audience Award／審査委員特別賞／合同会社DMM.com賞／Innovator認定
role: 発案、全体設計、スマホ向け画面の実装、レビュー、README・仕様書
tech: [Rust, Tauri, React, TypeScript, WebSocket, WebRTC, Windows API, SVG, CSS]
links:
  - { label: "GitHub: jphacks/kz_2613", url: "https://github.com/jphacks/kz_2613", kind: repo }
  - { label: 紹介動画, url: "https://youtu.be/FlAFLxX7QEQ", kind: video }
  - { label: 大会情報, url: "https://jphacks.com/information/award-finalists2026/", kind: info }
related: [works/screact, works/4dx-home]
---

## 制作メモ

ゲームの操作を移動や視点、攻撃などに分け、各プレイヤーのスマートフォンに担当操作を表示します。PC側で入力を統合することで、既存ゲームを協力プレイに変えます。Minecraftで実演しました。

操作を分けると一人ではできることが減りますが、その不自由さが協力する面白さになります。通信は状態共有にWebSocket、操作入力にWebRTCを使い分けました。READMEの見出しにもキャラクターのアニメーションを組み込みました。
