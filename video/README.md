# 9me.dev の紹介動画

https://9me.dev を紹介する 22 秒の動画（1920×1080、60fps、H.264 の MP4）を作るコードです。X への投稿用に作りました。公開中のサイトを実際に操作して撮り、Remotion で枠・カーソル・カメラを付けます。経緯と検証の記録は Issue #333 にあります。

完成版の MP4 は GitHub Release に添付しています。録画の素材と書き出した動画は Git に入れていません。

## 作り直す

```sh
cd video
pnpm install
pnpm build    # 収録（pnpm record）と書き出し（pnpm render）→ out/9me-demo.mp4
```

| コマンド      | すること                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm record` | 公開中のサイトを撮る。コマの画像と `take.json` を `public/take/` に書く（約 1 分）                 |
| `pnpm render` | `public/take/` から動画を書き出す（約 1 分）                                                       |
| `pnpm studio` | Remotion Studio で編集結果を確かめる                                                               |
| `pnpm frames` | 書き出した動画からコマを抜き、一覧画像を `out/sheets/` に書く（`pnpm frames out/9me-demo.mp4 12`） |
| `pnpm check`  | 型を検査する                                                                                       |

- Node 24 以上が必要です。ブラウザはリポジトリ直下の Playwright（1.65.2）が入れた Chromium を使います。入っていなければ、リポジトリ直下で `pnpm exec playwright install chromium` を実行してください。
- ffmpeg は Remotion に同梱されています。`pnpm frames` だけは PATH 上の ffmpeg を使います。
- 撮り直すたびに同じ映像になります。乱数の種と時計を固定しているためです。試したときは尺・コマ数・操作の時刻が完全に一致し、映像の差は SSIM で最小 0.993 でした。ただし、サイトの内容や見た目が変わると映像も変わります。

## 構成

```
scenario.ts          操作シナリオ。開く・待つ・動かす・押す・掴む・スクロール・印を順に書く
record/
  capture.ts         決定的な 60fps の収録（描画と時計を 1 コマずつ進める）
  director.ts        カーソル・クリック・ドラッグ・スクロールを実際の入力として送り、位置と時刻を記録する
  record.ts          収録の入口
  contact-sheet.ts   レビュー用のコマの一覧
src/
  edit.ts            編集の台本。映す範囲と、印を基準にしたカメラのキーフレーム
  camera.ts          枠の配置とカメラの計算（弾まない緩急、寄ったときの構図の補正）
  Demo.tsx           背景・ブラウザ枠・URL のバー・締めの文字
  Cursor.tsx         カーソルと、押したときの輪
public/fonts/        サイトと同じ書体（IBM Plex Sans・JetBrains Mono。OFL）
```

## 流れ

| 秒（目安） | ページ   | 操作とカメラ                                                                            |
| ---------- | -------- | --------------------------------------------------------------------------------------- |
| 0–3        | 入口     | ロゴが部品から組み上がる。寄った状態からゆっくり引く                                    |
| 3–5        | 入口     | ロゴの横の余白を 2 回押す。部品が飛び出し、文字がほどけて組み直る                       |
| 5–6.5      | 入口     | Open へ寄り、ホバーで反転したボタンを押す                                               |
| 6.5–8      | → Home   | 全体へ引く。View Transition でロゴがヘッダーへ移り、Home のロゴと眼鏡が組み上がる       |
| 8–11       | Home     | キャラクターを掴んでロゴの上へ運ぶ                                                      |
| 11–14.5    | Home     | スクロールして代表作品へ寄り、カードを押す                                              |
| 14.5–17    | 作品詳細 | カードの画像が移る遷移。作品名・受賞・担当に軽く寄る                                    |
| 17–19      | 作品詳細 | ダークモードに切り替える。押した位置から円が広がる                                      |
| 19–22      | → Home   | ヘッダーのロゴで Home へ戻り、ダークのままロゴが組み上がる。枠を縮めて「9me.dev」を出す |

## 直すとき

- 操作を変えるときは、`scenario.ts` を直します。`mark("名前", セレクター)` を置くと、その時刻と要素の箱が `take.json` に残ります。
- カメラを変えるときは、`src/edit.ts` のキーフレーム（動き始めのコマ・動く時間・倍率・注目点）を直します。コマは印から相対で決めているため、操作の秒数が変わってもカメラは追従します。直したあとは `pnpm render` だけで書き出せます。
- 見た目を変えるときは、背景・枠・URL のバーは `src/Demo.tsx`、カーソルは `src/Cursor.tsx` にあります。
- 書き出したら `pnpm frames` でコマを時系列に並べ、カーソルの位置・遷移・文字の読みやすさを確かめます。

## 道具の選び方

要件の候補（agent-screenplay、programatic-demo、paralect product-demo、DemoStudio、compozy demo-video、MengTo browser-video-recording、snapcn remotion-product-demo、agent-video-toolkit、HyperFrames、Remotion skills ほか）を比べ、試作しました。詳細は #335 にあります。

- 収録は自作しました。既存のスキル・ツールは実時間の画面録画（CDP screencast・Playwright の recordVideo）か、サイトの挙動を変える方式（CSS の transition を遅くする、iframe に入れる）でした。試作では、screencast は 1920×1080 で実測 47fps でした。遷移の前後で最大 233ms コマが抜け、画素の倍率を上げても CSS px のまま返ってきました。このサイトの魅力はロゴの組み上がり・View Transition・キャラクターの動きにあるため、それを落とさずに撮れる方式を選びました。
  - ヘッドレスシェルの deterministic mode で `HeadlessExperimental.beginFrame` を呼び、描画を 1 コマずつ進めて画像を受け取ります。
  - `Emulation.setVirtualTimePolicy` で、JS の時計（Date・performance.now・setTimeout）も 1 コマ 16.67ms ずつ進めます。描画の時刻（frameTimeTicks）も同じ刻みにそろえます。
  - 画素の倍率は起動時の `--force-device-scale-factor=2` で決めます。1280×720 のビューポートを 2560×1440 で撮るので、寄っても文字が粗くなりません。
  - サイトのコードと CSS には手を入れていません。変えたのは `Math.random` を種つきにしたことだけで、毎回同じ映像にするためです。
- 編集には Remotion を使いました。React と TypeScript でカーソル・カメラ・枠をコマ単位で描けて、再生成が容易です。Remotion 公式の Agent Skills（remotion-markup・remotion-render・remotion-license）の指針に従いました。動きは `useCurrentFrame()` で計算し、CSS の transition は使いません。緩急は弾まないベジェ曲線です。
- 操作した要素の箱にカメラを合わせることと、弾まないカメラは agent-screenplay から、クリックの記録からカメラを組み立てることは programatic-demo から取り入れました。

## ライセンス

- Remotion は従業員 3 名以下の個人・組織なら無料です（[Remotion License](https://www.remotion.dev/docs/license)）。書き出しでは `--license-key=free-license` を渡しています。
- 書体は SIL Open Font License です（`public/fonts/` にライセンスを同梱）。
