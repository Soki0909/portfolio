---
title: Utatane
summary: 待っているAIエージェントを休眠させてメモリを空ける、Windows用のターミナル。
group: solo
form: 個人開発
order: 0
period: { label: 2026年12月〜, start: "2026-12", end: null }
status: 継続開発中
highlight: 2026年12月24日 GitHubで公開
achievements: 2026年12月24日 GitHubで公開
role: 個人開発
tech: [Rust, JavaScript, Windows API, WebView2, xterm.js, WebSocket, Tailscale, MCP]
links:
  - { label: GitHub, url: "https://github.com/Soki0909/Utatane", kind: repo }
---

## 作品について

AIエージェントは次の指示を待っているだけでも、会話1つで200〜400MBのメモリを使います。閉じると続きの会話を探して開き直すことになるため、待っている間だけ止めて、続きから再開できるターミナルがほしいと思って作りました。

Claude Code、Codex、AntigravityのCLIを、1つの画面に並べて使えます。30分使っていないエージェントは自動で終了し、文を送ると会話の続きから再開します。Claude Codeの会話1つでは、メモリの使用量が229MBから3.3MBに下がりました。

本体も軽くするためにRustで作りました。スマートフォンからも同じ会話を開けます。
