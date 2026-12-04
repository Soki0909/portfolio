---
title: 4DX@HOME
summary: AIで映像を解析し、振動・光・風・水などの効果を映像に合わせて再生する家庭用4Dシステム。
group: featured
form: チーム開発
order: 3
period: { label: 2025年10月〜, start: "2025-10", end: null, maintenanceFrom: "2026-03" }
status: 保守・運用中（Android版を展示で使用。新しい機能の開発は休止中）
highlight: JPHACKS 2025 審査委員特別賞・企業賞3社
achievements: JPHACKS 2025 Hack Day（金沢会場）HackDay Audience Award・Award Day Finalist／JPHACKS 2025 Award Day 審査委員特別賞・JPHACKS Innovator認定／企業賞：株式会社PLAY賞・株式会社東海理化賞・ULSコンサルティング株式会社賞／技育博2025 Vol.6 展示（Android版）／インタラクション2026 インタラクティブ発表（共著・第3著者）
role: Web版：要件定義、全体設計、APIサーバー、Raspberry Pi側の通信・制御、仕様書／Android版：BLE接続管理、ESP32ファームウェア
tech: [Python, FastAPI, React, TypeScript, WebSocket, MQTT, Raspberry Pi, Kotlin, Jetpack Compose, Media3 ExoPlayer, ESP32, Arduino, PlatformIO, BLE GATT]
links:
  - { label: "GitHub: jphacks/kz_2504（Web版）", url: "https://github.com/jphacks/kz_2504", kind: repo }
  - { label: "GitHub: wildcard-project/4d-at-home-android（Android版）", url: "https://github.com/wildcard-project/4d-at-home-android", kind: repo }
  - { label: 紹介動画, url: "https://www.youtube.com/watch?v=t1n5mQZU_nM", kind: video }
  - { label: 論文情報, url: "https://www.interaction-ipsj.org/proceedings/2026/data/bib/2D60.html", kind: doc }
  - { label: 大会情報, url: "https://jphacks.com/2025/result/innovator/", kind: info }
---

## 作品について

専用の映像ではなく、手元の動画から演出のタイムラインを作る家庭用の4Dシステムです。AIで映像を解析し、振動・光・風・水などの効果を、動画の再生位置に合わせて装置に実行させます。

JPHACKS 2025で作った最初のWeb版は、Webアプリ、APIサーバー、Raspberry Pi、効果装置をつなぐ構成でした。展示に向けて2026年1月末から約1週間でAndroid版に作り直し、スマートフォンからBLEで3台の装置（ESP32）へ直接指示する構成にしました。これにより、Raspberry Piとクラウド上のサーバーが不要になりました。現在はAndroid版で動作し、展示で使っています。

## 担当したこと

Web版では、要件定義と全体設計、APIサーバー、WebとRaspberry Piの間の通信・制御の実装、技術仕様書とREADMEを担当しました。動画の再生時刻を200ms間隔で装置側へ送り、効果のタイムラインと照らし合わせて動かします。

Android版では、3台の装置との接続管理とESP32のファームウェアを担当しました。インタラクション2026では共著者（第3著者）として、展示の設営と説明を担当しました。
