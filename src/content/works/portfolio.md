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

作品や実績が伝わる明快さと、見て回る楽しさの両立を目指して、旧サイトを作り直しました。文章や配置は固定し、表現だけが閲覧者の操作に反応して変わります。

ページを一緒に見て回るキャラクターがいます。画面上の文字や画像、罫線をリアルタイムに測って足場にし、ダイクストラ法で経路を探しながら、スクロールやページの移動についてきます。持ち物を拾ったり、つまんで運んだりもできます。フッターのスイッチから、認識している足場と探索の経路を表示できます。

Astro・TypeScript・標準のCSSで作り、動きが要る部分だけJavaScriptを足しています。
