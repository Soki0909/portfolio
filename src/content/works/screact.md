---
title: Screact
summary: スマートフォンとPCだけで、普通のモニターやプロジェクターを指で操作できるようにするシステム。
group: featured
form: ハッカソンでのチーム開発
order: 1
period: { label: 2026年7月〜, start: "2026-07", end: null }
status: 継続開発中
highlight: THE HACK 2026 本戦 大賞
achievements: THE HACK 2026 オンラインブロック予選1位・本戦 大賞（45チーム）／技育博2026 Vol.2 CARTA HOLDINGS賞／技育展2026 決勝 ウイングアーク１ｓｔ株式会社 スポンサー賞・株式会社SHIFT スポンサー賞
role: Androidの手指認識、UX設計、実機検証、発表、技術文書
tech: [Kotlin, MediaPipe, OpenCV, ArUco, Flutter Desktop, UDP, WebSocket, One Euro Filter]
links:
  - { label: 大学広報, url: "https://www.kanazawa-it.ac.jp/kitnews/2026/0902_hack.html", kind: info }
  - { label: 大会情報, url: "https://geek.supporterz.jp/geekten/2026", kind: info }
---

## 作品について

スマートフォンのカメラで手の骨格と画面を認識し、斜めから撮影しても指先の位置を画面上の座標に変換します。PC側で座標を平滑化し、ジェスチャーをクリックや描画、スクロールに変換します。

位置合わせやPCの発見を自動化し、専用のタッチディスプレイを用意しなくても使えるようにしました。操作の安定性と導入の手軽さを中心に、継続して開発しています。

## 担当したこと

Android側の手指認識を中心に実装しました。UXの設計と実機での検証、発表も担当し、READMEとAndroid・デスクトップ・通信の仕様書を書きました。
