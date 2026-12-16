# 9me.dev の紹介動画

https://9me.dev を紹介する約 29 秒の動画（1920×1080、60fps、H.264 の MP4）を作るコードです。X への投稿用に作りました。公開中のサイトを実際に操作して撮り、Remotion で枠・カーソル・カメラを付けます。経緯と検証の記録は Issue #356（v4）、#350（v3）、#342（v2）、#333（v1）にあります。

完成版の MP4 は GitHub Release に添付しています。録画の素材と書き出した動画は Git に入れていません。

## 作り直す

```sh
cd video
pnpm install
pnpm build    # 収録（pnpm record）と書き出し（pnpm render）→ out/9me-demo.mp4
```

| コマンド      | すること                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm record` | 公開中のサイトを撮る。コマの画像と `take.json` を `public/take/` に書く（約 1 分）。`pnpm record 別のシナリオ.ts` で試し撮りもできる |
| `pnpm render` | `public/take/` から動画を書き出す（約 1 分）                                                                                         |
| `pnpm studio` | Remotion Studio で編集結果を確かめる                                                                                                 |
| `pnpm frames` | 書き出した動画からコマを抜き、一覧画像を `out/sheets/` に書く（`pnpm frames out/9me-demo.mp4 12`）                                   |
| `pnpm check`  | 型を検査する                                                                                                                         |

- Node 24 以上が必要です。ブラウザはリポジトリ直下の Playwright（1.65.2）が入れた Chromium を使います。入っていなければ、リポジトリ直下で `pnpm exec playwright install chromium` を実行してください。
- ffmpeg は Remotion に同梱されています。`pnpm frames` だけは PATH 上の ffmpeg を使います。
- 撮り直すたびに同じ映像になります。乱数の種と時計を固定しているためです。試したときは尺・コマ数・操作の時刻が完全に一致し、映像の差は SSIM で最小 0.993 でした。ただし、サイトの内容や見た目が変わると映像も変わります。

## 構成

```
scenario.ts          操作シナリオ。開く・待つ・動かす・押す・掴む・スクロール・印を順に書く
record/
  capture.ts         決定的な 60fps の収録（描画と時計を 1 コマずつ進める）
  director.ts        カーソル・クリック・ドラッグ・スクロールを実際の入力として送り、位置と時刻を記録する。
                     毎コマ、カーソルの下の要素の CSS の cursor、追う要素（キャラクター）の箱、
                     スクロール位置、キャラクターの持ち物と台詞も記録する
  record.ts          収録の入口
  contact-sheet.ts   レビュー用のコマの一覧
src/
  edit.ts            編集の台本。映す範囲と、印を基準にしたカメラのキー（キーごとに理由を書く）
  camera.ts          枠の配置、要素に寄る倍率の決め方、カメラの計算（寄る・引く・追う）
  vendor/lens.ts     カメラの補間（programatic-demo から移植。MIT）
  Demo.tsx           背景・ブラウザ枠・URL のバー・終わりの画面（ロゴは ../src/lib/logo.ts の字形）
  Cursor.tsx         Windows 風のカーソル（矢印・指差し・開いた手・閉じた手）と、押したときの輪
public/fonts/        サイトと同じ書体（IBM Plex Sans・JetBrains Mono。OFL）
```

## 流れ

| 秒（目安） | ページ   | 操作とカメラ                                                                                                      |
| ---------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| 0–1.5      | 入口     | ロゴが部品から組み上がる。等倍で止める                                                                            |
| 1.5–2.9    | 入口     | カーソルが入って Open へ。ロゴと Open が入る広さへ寄り、ホバーで反転したボタンを押す                              |
| 2.9–5.6    | → Home   | 等倍へ引く。View Transition でロゴがヘッダーへ移り、Home のロゴと眼鏡が組み上がる                                 |
| 5.6–7.6    | Home     | 等倍のまま、600px を一定の速さ（300px/秒）で流す。キャラクターが跳び移りながらついてくる                          |
| 7.6–11.9   | Home     | 止まると、キャラクターが「代表作品」の箱へ向かう。走って跳ぶ長い移動の始まりから 2.4 倍で追い、跳ぶあいだだけ引く |
| 11.9–15.0  | Home     | 同じ倍率で掴み（開いた手 → 閉じた手）、次に開く作品のカードの上へ運んで放す。運ぶあいだに引く                     |
| 15.0–18.4  | 作品詳細 | そのカードを押す。カードの画像が詳細へ移る遷移に合わせて引く                                                      |
| 18.4–24.9  | 作品詳細 | 等倍のまま、一番下まで一定の速さ（520px/秒）で流す。キャラクターがついてくる                                      |
| 24.9–26.9  | 作品詳細 | 一番下でキャラクターが手を振り「最後まで見てくれてありがとう」と言う。フッターのロゴと一緒に寄る                  |
| 26.9–29.4  | 終わり   | 入口と同じ並びの画面へ切り替える。PORTFOLIO、部品から組み上がる kume のロゴ、Open の位置に 9me.dev                |

## 直すとき

- 操作を変えるときは、`scenario.ts` を直します。`mark("名前", セレクター)` を置くと、その時刻と要素の箱が `take.json` に残ります。`follow("名前", セレクター)` で、要素の箱を毎コマ残せます。キャラクターの持ち替えや台詞は `until(条件, 最長の秒数)` で待ち、時刻を決め打ちしません。スクロールは `glide(量, 秒)` で一定の速さで流します（`scroll` は一気に動かす）。
- カメラを変えるときは、`src/edit.ts` のキーを直します。キーは「動き始めのコマ（印からの相対）・行き先（`frame(箱)` で要素に寄る）・所要時間（省くと自動）・理由」です。直したあとは `pnpm render` だけで書き出せます。
- カメラの規則（#343・#350）：寄るのは操作のまとまりごとに 1 回で、1.45 倍以上にします。スクロールと遷移は等倍で見せます。同じまとまりの中で倍率を少しだけ変えると、枠が震えたように見えるので避けます。
- 動く相手を追うキーは `track` に相手の位置を渡します。収録済みの軌跡を前後対称に平滑化して中心に置くので、ばねで後から追うときのような遅れが出ず、大きく跳んでも画面から外れません。`minScale` を渡すと、相手が速く動くあいだだけ引きます（走るくらいでは引きません）。持ち替えに寄り始めるコマは、`edit.ts` が軌跡から最後の長い移動の始まりを探して決めます。
- 終わりの一言は乱数で 2 つから選ばれます。「最後まで見てくれてありがとう」にならないときは、`DEMO_SEED=10 pnpm record` のように乱数の種を変えて撮り、合う種を `record/record.ts` の既定値にします（いまは 9）。
- 見た目を変えるときは、背景・枠・URL のバー・終わりの画面は `src/Demo.tsx`、カーソルは `src/Cursor.tsx` にあります。
- 書き出したら `pnpm frames` でコマを時系列に並べ、カーソルの位置・遷移・文字の読みやすさを確かめます。

## 参考にしたスキルと取り入れた点

v1 のあと、カメラとカーソルを他のスキルの実装から学んで作り直しました（#343）。

- [programatic-demo](https://github.com/ashrafchowdury/programatic-demo)（MIT）
  - カメラの補間を移植しました（`src/vendor/lens.ts`）。倍率は対数で補間し、中心は「(中心, 1/倍率) の直線」の上を動かします。寄る点が画面上で止まったまま寄るので、対象が揺れません。v1 では倍率と中心を別々に補間していたため、寄るあいだに対象が弧を描いて揺れていました。
  - 緩急 `cubic-bezier(0.3, 0, 0.1, 1)` と、距離と倍率の差から決める所要時間も移植しました。遠くへ横に動くときは、いったん少し引いて寄り直す 1 本の曲線にします。
  - 寄る倍率は 1.45 倍以上にする、押せる所の上ではカーソルを手にする、という規則を取り入れました。
  - 参考動画をコマ単位で実測した記録から、溶暗を使わずに切り替えることを取り入れました。
- [agent-screenplay](https://github.com/gmpetrov/agent-screenplay)（MIT）
  - カーソルの動かし方（最小躍度の緩急、ゆるい弧、距離から決める所要時間）を取り入れました。
  - 要素に寄る倍率の決め方（箱の幅の 2.4 倍・高さの 3.2 倍が収まる値）と、寄ったときにカーソルを少しだけ大きくする描き方を取り入れました。
  - 近い操作のあいだは引かずに寄ったまま動く、という考え方を取り入れました。
- ズームの指針（Screen Studio、Tella、Open Design、CapCut）からは、動くあいだは読めないので止まってから読む時間を取ること、カーソルとカメラを同時に追わせないことを取り入れました。

自作したのは、収録（下記）と、ページの CSS の `cursor` をそのまま記録して Windows 風の手を描くことです。キャラクターは掴める所で `grab`、掴んでいるあいだ `grabbing` を指定しているので、実際のブラウザと同じ形になります。

## 道具の選び方

要件の候補（agent-screenplay、programatic-demo、paralect product-demo、DemoStudio、compozy demo-video、MengTo browser-video-recording、snapcn remotion-product-demo、agent-video-toolkit、HyperFrames、Remotion skills ほか）を比べ、試作しました。詳細は #335 にあります。

- 収録は自作しました。既存のスキル・ツールは実時間の画面録画（CDP screencast・Playwright の recordVideo）か、サイトの挙動を変える方式（CSS の transition を遅くする、iframe に入れる）でした。試作では、screencast は 1920×1080 で実測 47fps でした。遷移の前後で最大 233ms コマが抜け、画素の倍率を上げても CSS px のまま返ってきました。このサイトの魅力はロゴの組み上がり・View Transition・キャラクターの動きにあるため、それを落とさずに撮れる方式を選びました。
  - ヘッドレスシェルの deterministic mode で `HeadlessExperimental.beginFrame` を呼び、描画を 1 コマずつ進めて画像を受け取ります。
  - `Emulation.setVirtualTimePolicy` で、JS の時計（Date・performance.now・setTimeout）も 1 コマ 16.67ms ずつ進めます。描画の時刻（frameTimeTicks）も同じ刻みにそろえます。
  - 画素の倍率は起動時の `--force-device-scale-factor=2` で決めます。1280×720 のビューポートを 2560×1440 で撮るので、寄っても文字が粗くなりません。
  - サイトのコードと CSS には手を入れていません。変えたのは `Math.random` を種つきにしたことだけで、毎回同じ映像にするためです。
- 編集には Remotion を使いました。React と TypeScript でカーソル・カメラ・枠をコマ単位で描けて、再生成が容易です。Remotion 公式の Agent Skills（remotion-markup・remotion-render・remotion-license）の指針に従いました。動きは `useCurrentFrame()` で計算し、CSS の transition は使いません。

## ライセンス

- Remotion は従業員 3 名以下の個人・組織なら無料です（[Remotion License](https://www.remotion.dev/docs/license)）。書き出しでは `--license-key=free-license` を渡しています。
- 書体は SIL Open Font License です（`public/fonts/` にライセンスを同梱）。
- `src/vendor/lens.ts` は programatic-demo（MIT）から移植しました。programatic-demo と agent-screenplay のライセンスは `src/vendor/` に同梱しています。
