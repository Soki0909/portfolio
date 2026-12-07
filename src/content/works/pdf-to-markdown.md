---
title: pdf_to_markdown
summary: PDFファイルをMarkdownへ変換するコマンドラインツール。
group: solo
form: 個人開発
order: 3
period: { label: 2026年1月, start: "2026-01", end: "2026-01" }
role: 個人開発
tech: [Python, pdfplumber]
links:
  - { label: "GitHub: Soki0909/pdf_to_markdown", url: "https://github.com/Soki0909/pdf_to_markdown", kind: repo }
---

## 作品について

PDFからテキストと表を抜き出し、Markdownに変換するコマンドラインツールです。

- PDF内の表をMarkdownの表に変換する
- 装飾のために重ねて配置された文字を、位置情報をもとに取り除く
- フォルダの構成を保ったまま、複数のPDFをまとめて変換する
- ページごとのファイルと、全ページを1つにまとめたファイルのどちらでも出力できる
