---
title: Re:Cooplay
summary: 一人用のPCゲームを改造せず、2〜4人で一つのキャラクターを分担操作できるシステム。
group: featured
form: ハッカソンでのチーム開発
order: 2
period: { label: 2026年10月〜, start: "2026-10", end: null }
status: 継続開発中
highlight: JPHACKS 2026 審査委員特別賞・合同会社DMM.com賞
achievements: JPHACKS 2026 Hack Day（金沢会場）HackDay Audience Award・Award Day Finalist／JPHACKS 2026 Award Day 審査委員特別賞・JPHACKS Innovator認定・合同会社DMM.com賞
role: 発案、全体設計、スマートフォン向け画面の実装、レビュー、README・仕様書
tech: [Rust, Tauri, React, TypeScript, WebSocket, WebRTC, Windows API, SVG, CSS]
links:
  - { label: GitHub, url: "https://github.com/jphacks/kz_2613", kind: repo }
  - { label: 紹介動画, url: "https://youtu.be/FlAFLxX7QEQ", kind: video }
  - { label: READMEの記事を読む, url: "https://zenn.dev/9me/articles/a56f10b524878f", kind: article }
  - { label: 大会情報, url: "https://jphacks.com/2026/result/", kind: info }
---

## 作品について

一人用のPCゲームを改造せずに、一つのキャラクターの操作（移動・視点・攻撃など）を2〜4人で分担して遊べるようにするシステムです。参加者は自分のスマートフォンのブラウザから参加し、担当する操作だけが並んだ画面をコントローラーとして使うので、専用のコントローラーを用意する必要はありません。PC側で全員の入力をまとめてゲームへ送ります。

ゲームの操作名とキー設定を読み取り、独自のAIが操作の意味のつながりと負担の釣り合いを見て、参加人数に合わせた分担を作ります。特定のタイトルに限らず、さまざまなジャンルのゲームで遊べます。

操作を分けると一人でできることは減りますが、その不自由さが、声を掛け合って協力する面白さになります。通信は、確実に届けたい状態の共有にWebSocket、遅延を抑えたい操作入力にWebRTCを使い分けています。

## 担当したこと

発案と全体設計に関わり、スマートフォン側の画面の実装とレビューを担当しました。スマートフォンの操作画面の作りを統一し、ホストが準備完了を示してから役割ごとの操作に移る流れを決めました。README、総合仕様書、通信仕様書も書いています。

## README

READMEは「READMEらしくないREADME」を目指して作り込みました。作品名の見出しではキャラクターが文字の上で遊び、受賞結果は金沢から東京への路線図で表しています。図と実際の画面の録画で、読み進めるだけで遊び方と仕組みが分かる構成です。

[READMEを見る（GitHub）](https://github.com/jphacks/kz_2613#readme)
