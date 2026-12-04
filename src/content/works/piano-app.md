---
title: 3D電子ピアノ（PianoApp）
summary: 3D空間の鍵盤をクリックして演奏でき、音色やオクターブの変更、自動演奏にも対応する電子ピアノ。
group: class
form: 授業での個人制作
order: 1
period: { label: 2025年度前期, start: "2025-04", end: "2025-09", approximate: true }
role: 設計・実装（3Dモデル、描画、音の合成、楽譜・音色の読み込み）
tech: [C, OpenGL, GLUT, Blender, miniaudio]
links:
  - { label: "GitHub: Soki0909/PianoApp", url: "https://github.com/Soki0909/PianoApp", kind: repo }
---

## 作品について

情報工学科3年前期の授業「コンピュータグラフィックス」で制作した、3D空間の電子ピアノです。Blenderで作ったモデルをOpenGLで描画し、視点を動かしながら鍵盤をクリックして演奏できます。

録音した音源を使わず、加算合成とADSRエンベロープで音をリアルタイムに生成し、ピアノ、矩形波、のこぎり波、声に似た音の4種類の音色を用意しました。音色と楽譜は独自の形式のテキストファイルで定義し、プログラムを作り直さずに差し替えられるようにしています。
