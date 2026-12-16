/**
 * 実際のサイトを 60fps でコマ落ちなく撮る（決定的収録）。
 *
 * ふつうの画面録画（CDP screencast・recordVideo）は実時間で撮るため、重い場面でコマが抜け、
 * 解像度も CSS px に縛られる。ここでは描画と時計をこちらから 1 コマずつ進める。
 * - 描画：ヘッドレスシェルの deterministic mode で `HeadlessExperimental.beginFrame` を呼び、
 *   そのコマの画像を受け取る。描画の時刻（frameTimeTicks）は 1 コマ 16.67ms ずつ進める
 * - 時計：`Emulation.setVirtualTimePolicy` で JS の時計（Date・performance.now・setTimeout）も
 *   同じだけ進める。通信の待ちのあいだは時計を止めるので、読み込みの遅さは映像に出ない
 * サイトのコードや CSS には手を入れない。rAF・CSS アニメーション・View Transitions は本来の速さで動く。
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  chromium,
  type Browser,
  type BrowserContext,
  type CDPSession,
  type Page,
} from "playwright-core";

export const FPS = 60;
const FT = 1000 / FPS;

export type CaptureOptions = {
  /** CSS px のビューポート */
  width: number;
  height: number;
  /** 画素の倍率（2 なら 2560×1440 で撮る） */
  scale: number;
  /** 書き出し先（コマの画像と take.json） */
  outDir: string;
  /** JPEG の画質 */
  quality: number;
  /** Math.random の種（毎回同じ映像にする） */
  seed: number;
};

type Pending = Promise<unknown>;

export class Capture {
  readonly opts: CaptureOptions;
  browser!: Browser;
  context!: BrowserContext;
  page!: Page;
  cdp!: CDPSession;
  /** 保存したコマの数（＝映像の長さ） */
  count = 0;
  /** 撮影中なら true。読み込みの前などは描画だけ進めて保存しない */
  recording = false;
  /** 1 コマ描くたびに呼ぶ（カーソルの位置などを記録する） */
  onFrame: (index: number) => void = () => {};
  /** コマを撮った直後に、ページの状態を測る（カーソルの種類など）。onFrame より先に呼ぶ */
  probe: (() => Promise<void>) | null = null;
  private ticks: number | null = null;
  private writes: Promise<void>[] = [];
  private framesDir: string;
  private last = "";

  constructor(opts: CaptureOptions) {
    this.opts = opts;
    this.framesDir = join(opts.outDir, "frames");
  }

  async launch() {
    rmSync(this.framesDir, { recursive: true, force: true });
    mkdirSync(this.framesDir, { recursive: true });
    const { width, height, scale } = this.opts;
    this.browser = await chromium.launch({
      args: [
        // 描画をこちらから進める（ヘッドレスシェルの決定的モード）
        "--deterministic-mode",
        "--enable-begin-frame-control",
        "--disable-new-content-rendering-timeout",
        "--run-all-compositor-stages-before-draw",
        "--disable-threaded-animation",
        "--disable-threaded-scrolling",
        "--disable-checker-imaging",
        // ホイールのスクロールを滑らかにする処理はこちらで行う（1 コマごとの量を決める）
        "--disable-smooth-scrolling",
        "--hide-scrollbars",
        // 画素の倍率はブラウザの起動時に決める（エミュレーションの倍率は beginFrame の画像に効かない）
        `--force-device-scale-factor=${scale}`,
        `--window-size=${width},${height}`,
      ],
    });
    this.context = await this.browser.newContext({
      viewport: null,
      colorScheme: "light",
      reducedMotion: "no-preference",
      locale: "ja-JP",
      timezoneId: "Asia/Tokyo",
    });
    // 乱数だけを種つきにする（部品の飛び方・台詞の選び方を毎回同じにする。挙動は変えない）
    await this.context.addInitScript((seed: number) => {
      let s = seed >>> 0;
      Math.random = () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }, this.opts.seed);
    this.page = await this.context.newPage();
    this.cdp = await this.context.newCDPSession(this.page);
    await this.cdp.send("Emulation.setVirtualTimePolicy", { policy: "pause" });
  }

  /** 仮想時間を 1 コマ分進める。通信の待ちがあれば、終わるまで時計を止める */
  private advance(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, 10_000);
      this.cdp.once("Emulation.virtualTimeBudgetExpired", () => {
        clearTimeout(timer);
        resolve();
      });
      this.cdp
        .send("Emulation.setVirtualTimePolicy", {
          policy: "pauseIfNetworkFetchesPending",
          budget: FT,
        })
        .catch(() => {
          clearTimeout(timer);
          resolve();
        });
    });
  }

  /** 1 コマ進めて描く。撮影中なら画像を保存する */
  async frame() {
    await this.advance();
    if (this.ticks === null) this.ticks = Number(process.hrtime.bigint()) / 1e6;
    this.ticks += FT;
    const save = this.recording;
    const r = (await this.cdp.send("HeadlessExperimental.beginFrame", {
      frameTimeTicks: this.ticks,
      interval: FT,
      ...(save ? { screenshot: { format: "jpeg", quality: this.opts.quality } } : {}),
    })) as { hasDamage: boolean; screenshotData?: string };
    if (!save) return;
    const index = this.count++;
    if (r.screenshotData) {
      const name = `${String(index).padStart(5, "0")}.jpg`;
      this.writes.push(
        writeFile(join(this.framesDir, name), Buffer.from(r.screenshotData, "base64")),
      );
      this.last = name;
    }
    // 変化のないコマは画像が返らない。直前のコマを使う
    this.frameFiles.push(this.last);
    if (this.probe) await this.probe();
    this.onFrame(index);
  }

  /** コマごとの画像のファイル名（変化のないコマは直前と同じ名前） */
  frameFiles: string[] = [];

  async frames(n: number) {
    for (let i = 0; i < n; i++) await this.frame();
  }

  /** CDP の入力などを送り、1 コマ描いてから結果を待つ。返ってこなければコマを足して待つ */
  async step(send: () => Pending[] | Pending | void) {
    const p = send();
    const list = p ? (Array.isArray(p) ? p : [p]) : [];
    let done = list.length === 0;
    const all = Promise.allSettled(list).then(() => (done = true));
    await this.frame();
    let extra = 0;
    while (!done && extra < 30) {
      await this.frame();
      extra++;
    }
    await all;
    return extra;
  }

  /** 撮影を始めずに描画だけ進めながら、promise の完了を待つ（読み込みなど） */
  async pumpUntil<T>(p: Promise<T>, maxFrames = 2000): Promise<T> {
    let done = false;
    const wrapped = p.finally(() => (done = true));
    let n = 0;
    while (!done && n < maxFrames) {
      await this.frame();
      n++;
    }
    return wrapped;
  }

  async finish(meta: Record<string, unknown>) {
    await Promise.all(this.writes);
    writeFileSync(
      join(this.opts.outDir, "take.json"),
      JSON.stringify({ fps: FPS, ...meta, frames: this.frameFiles }, null, 0),
    );
    await this.browser.close();
  }
}
