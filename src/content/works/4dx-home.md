---
title: 4DX@HOME
summary: AIで映像を解析し、振動・光・風・水などの効果を映像に合わせて再生する家庭用4Dシステム。
group: featured
form: チーム開発
order: 3
period: { label: 2025年10月〜, start: "2025-10", end: null }
highlight: JPHACKS 2025 審査委員特別賞・企業賞3社
achievements: JPHACKS 2025 Best Hackday Award／審査委員特別賞／PLAY・東海理化・ULS賞／Innovator認定。インタラクション2026 共著（第3著者）
role: 要件定義、全体設計、APIサーバー、Raspberry Pi側の通信・制御、仕様書
tech: [Python, FastAPI, React, TypeScript, WebSocket, MQTT, Raspberry Pi]
links:
  - { label: "GitHub: jphacks/kz_2504", url: "https://github.com/jphacks/kz_2504", kind: repo }
  - { label: 紹介動画, url: "https://www.youtube.com/watch?v=t1n5mQZU_nM", kind: video }
  - { label: 論文情報, url: "https://www.interaction-ipsj.org/proceedings/2026/data/bib/2D60.html", kind: doc }
  - { label: 大会情報, url: "https://jphacks.com/2025/result/innovator/", kind: info }
related: [works/4d-at-home-android, works/screact, works/recooplay]
---

## 制作メモ

専用映像ではなく、手元の動画から演出タイムラインを生成する仕組みを作りました。WebアプリとAPIサーバー、Raspberry Pi、効果装置をつなぎ、動画の再生位置に合わせて動作させます。WebSocketによる同期メッセージは200ms間隔です。

インタラクション2026では「映像の意味論的文脈に基づく演出自動生成と分散制御を用いた家庭用4Dシステム」の共著者として、展示設営と説明を担当しました。後にAndroid版も制作しました。
