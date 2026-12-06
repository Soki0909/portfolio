---
title: ポートフォリオサイト（このサイト）
summary: 作品・活動を一覧と時系列の両方からたどれる、いま見ているこのサイト。
group: solo
form: 個人開発
order: 5
period: { label: 2026年12月〜, start: "2026-12", end: null }
role: 個人開発
status: 継続開発中
tech: [Astro, TypeScript, CSS, Cloudflare Workers, Playwright, Vitest]
related: [works/portfolio]
---

## 作品について

旧サイトを作り直し、作品・活動の内容をデータとして持ち、一覧・詳細・History（時系列）を同じデータから組み立てるようにしました。主要な情報はJavaScriptなしでも読めるようにし、ページを一緒に見て回るキャラクターなどの遊び心は、情報の配置を変えない範囲で加えています。

表示はPlaywrightで複数の画面幅を自動で確かめ、公開物に載せてはいけない情報が入っていないかもビルドのたびに検査しています。
