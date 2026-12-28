---
title: ユイゾメ
summary: 水引を実際に結ぶ前に、結びの色を立体で確かめられるWebアプリ。
group: solo
form: 個人開発
order: 2
period: { label: 2026年11月〜, start: "2026-11", end: null }
status: 継続開発中
highlight: 2026年12月27日 正式版を公開
achievements: 2026年12月27日 正式版を公開
role: 個人開発
tech: [JavaScript, WebGL, Web Worker, PWA]
links:
  - { label: ユイゾメを開く, url: "https://mizuhiki-koubou-3a4f4129.pages.dev/product/", kind: site }
  - { label: GitHub, url: "https://github.com/Soki0909/mizuhiki-workbench", kind: repo }
---

## 作品について

水引でオリジナルの作品を作るとき、色の組み合わせがどう見えるかは、実際に結んでみるまで分かりません。水引を編んでいる知人からそう聞き、結んだ姿を画面で見ながら色を選べるアプリを作りました。

37種類の結びを1〜7本の水引で立体に描き、1本ずつ色を変えながら、いろいろな向きから確かめられます。季節の配色などのプリセットから選んだり、持っている水引の色を写真から登録したり、気に入った配色を並べて比べたりもできます。ベータ版の機能として、結びの形そのものも編集できます。

3Dモデルのファイルは使わず、紐がどこを通り、どこで上下に重なるかというデータから、ブラウザーの中で立体を組み立てています。結びをデータだけで持っているので、色や本数を自由に変えられます。
