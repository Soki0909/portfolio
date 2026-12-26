---
title: 整理番号の発行・管理システム
summary: QRコードで整理番号を発行し、受付状況をリアルタイムに管理するWebアプリ。
group: solo
form: 個人開発
order: 5
period: { label: 2025年10月, start: "2025-10", end: "2025-10" }
highlight: 2025年工大祭の屋台で3日間使用
achievements: 2025年工大祭の屋台で3日間使用
role: 個人開発
tech: [Node.js, Express, HTML, CSS, JavaScript, PWA, Render]
links:
  - { label: GitHub, url: "https://github.com/Soki0909/happy-chicken-ticket-system", kind: repo }
---

## 作品について

2025年の工大祭で、屋台「Happy Chicken」のために作った整理番号のシステムです。大学の決まりで紙の整理券を配れなかったため、Webアプリで発行できるようにしました。

来場者は店頭のQRコードをスマートフォンで読み取って整理番号を受け取り、店舗のスタッフは管理画面で番号の状態を更新します。番号は15分で自動的に無効になります。

GitHub Copilotを使い、約半日で設計・実装・デプロイまでを終えました。
