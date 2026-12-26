---
title: ポートフォリオサイト
summary: 作品・活動を一覧と時系列の両方からたどれる、いま見ているこのサイト。
group: solo
form: 個人開発
order: 6
period: { label: 2026年12月〜, start: "2026-12", end: null }
role: 個人開発
status: 継続開発中
tech: [Astro, TypeScript, CSS, Cloudflare Workers, Playwright, Vitest, GitHub Actions]
links:
  - { label: GitHub, url: "https://github.com/Soki0909/portfolio", kind: repo }
  - { label: 紹介記事を読む, url: "https://zenn.dev/9me/articles/f56d6e429bdf2b", kind: article }
related: [works/old-portfolio]
---

## 作品について

増えた実績を整理したかったことと、旧サイトが見づらく気に入っていなかったことから、新しく作り直しました。

作品や実績が伝わる明快さと、見て回る楽しさの両立を目指しています。文章や配置は固定し、表現だけが閲覧者の操作に反応して変わります。仕掛けに触れなくても、必要な情報はすべて読めます。

大半が読み物なので、UIフレームワークは使わず、静的なHTMLに動きが要る部分だけTypeScriptを足しています。

## キャラクター

ページを一緒に見て回るキャラクターがいます。情報を伝えるための文字や画像、罫線を、本来の役割はそのままに足場としても使いました。画面上の位置をリアルタイムに測り、ダイクストラ法で経路を探しながら、スクロールやページの移動についてきます。

持ち物を拾ったり、つまんで運んだりもできます。フッターのスイッチから、認識している足場と探索の経路を表示できます。
