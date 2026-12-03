---
title: EnCounter
summary: 近くにいる人と気分・興味が合ったときに、振動で出会いを知らせるAndroidアプリ。
group: team
form: チーム開発
order: 2
period: { label: 2026年2月5〜6日, start: "2026-02-05", end: "2026-02-06" }
highlight: スマプロハッカソン2026 最優秀賞
achievements: スマプロハッカソン2026 最優秀賞
role: アーキテクチャ設計、BLE通信、Firebase連携、マッチング、技術仕様書
tech: [BLE, Firebase Auth, Firestore, MVVM, Clean Architecture]
links:
  - { label: "GitHub: razy6174/EnCounter", url: "https://github.com/razy6174/EnCounter", kind: repo }
---

## 制作メモ

近くのユーザーをBLEで検知し、匿名認証・プロフィール・チャットにはFirebaseを使いました。近接検知とオンラインの情報管理を分けて設計しました。
