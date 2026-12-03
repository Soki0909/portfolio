---
title: 4D@HOME Android
summary: 4DX@HOMEの効果制御をスマートフォンに移し、BLEで3台の装置を直接操作するAndroidアプリ。
group: team
form: チーム開発
order: 3
period: { label: 2026年1月末〜2月1日, start: "2026-01", end: "2026-02-01", approximate: true }
highlight: 技育博2025 Vol.6（2026年2月1日）で展示
achievements: 技育博2025 Vol.6（2026年2月1日）で展示
role: Android移行、BLE接続管理、ESP32ファームウェア
tech: [Kotlin, Jetpack Compose, Hilt, Media3 ExoPlayer, ESP32, Arduino, PlatformIO, BLE GATT]
links:
  - { label: "GitHub: wildcard-project/4d-at-home-android", url: "https://github.com/wildcard-project/4d-at-home-android", kind: repo }
related: [works/4dx-home]
---

## 制作メモ

Web版では中継機を介していた制御を、AndroidとESP32の直接通信に変更しました。動画の再生時刻とJSONの演出イベントを対応させ、複数の装置を制御します。
