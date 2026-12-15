/**
 * 操作シナリオを実行する層。カーソル移動・クリック・ドラッグ・スクロールを、実際の入力（CDP）として
 * 1 コマずつサイトへ送り、その位置と時刻を記録する。編集（Remotion）はこの記録からカーソルとカメラを描く。
 */
import { Capture, FPS } from "./capture.ts";

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

/** 1 コマごとの状態（CSS px、ビューポート基準） */
export type FrameState = {
  x: number;
  y: number;
  /** ボタンを押しているか */
  down: boolean;
  /** カーソルを映すか（画面の外から入る前は映さない） */
  visible: boolean;
  url: string;
};

export type Mark = { name: string; frame: number; rect?: Rect };

const sec = (s: number) => Math.round(s * FPS);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export type Target = string | Point;

export class Director {
  readonly cap: Capture;
  cursor: Point;
  private down = false;
  private visible = false;
  private url = "";
  readonly states: FrameState[] = [];
  readonly marks: Mark[] = [];

  constructor(cap: Capture, start: Point) {
    this.cap = cap;
    this.cursor = { ...start };
    cap.onFrame = () => {
      this.states.push({ ...this.cursor, down: this.down, visible: this.visible, url: this.url });
    };
  }

  private get page() {
    return this.cap.page;
  }

  private trackUrl() {
    this.url = this.page.url();
  }

  /** ページを開く。読み込みが終わるまでは描画だけ進め、終わった時点から撮る */
  async open(url: string) {
    this.page.on("framenavigated", (f) => {
      if (f === this.page.mainFrame()) this.trackUrl();
    });
    await this.cap.pumpUntil(this.page.goto(url, { waitUntil: "commit" }));
    this.trackUrl();
    this.cap.recording = true;
  }

  async wait(s: number) {
    await this.cap.frames(sec(s));
  }

  /** 要素の箱（ビューポート基準）。複数あれば最初に見えているもの */
  async rect(selector: string): Promise<Rect> {
    const r = await this.page.evaluate((sel) => {
      const els = [...document.querySelectorAll(sel)];
      const el =
        els.find((e) => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight;
        }) ?? els[0];
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, width: b.width, height: b.height };
    }, selector);
    if (!r) throw new Error(`要素が見つからない: ${selector}`);
    return r;
  }

  private async point(t: Target, offset: Point = { x: 0.5, y: 0.5 }): Promise<Point> {
    if (typeof t !== "string") return t;
    const r = await this.rect(t);
    return { x: r.x + r.width * offset.x, y: r.y + r.height * offset.y };
  }

  /** 名前つきの時刻を残す（カメラのキーフレームの基準）。要素を渡すとその箱も残す */
  async mark(name: string, selector?: string) {
    const rect = selector ? await this.rect(selector) : undefined;
    this.marks.push({ name, frame: this.cap.count, ...(rect ? { rect } : {}) });
  }

  private sendMove(p: Point) {
    return this.cap.cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: p.x,
      y: p.y,
      button: this.down ? "left" : "none",
      buttons: this.down ? 1 : 0,
    });
  }

  /**
   * カーソルを動かす。緩急は 3 次の in-out、経路は少しだけ弧を描く（手で動かしたように見せる）。
   * 所要時間を省くと、距離から決める
   */
  async moveTo(
    t: Target,
    opts: { duration?: number; offset?: Point; bow?: number; track?: boolean } = {},
  ) {
    let to = await this.point(t, opts.offset);
    const from = { ...this.cursor };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = opts.duration ?? Math.min(1.1, Math.max(0.45, 0.35 + dist / 1400));
    const n = Math.max(1, sec(duration));
    const bow = (opts.bow ?? 0.08) * dist;
    // 進行方向に対して左へふくらませる
    const nx = dist ? -(to.y - from.y) / dist : 0;
    const ny = dist ? (to.x - from.x) / dist : 0;
    this.visible = true;
    for (let i = 1; i <= n; i++) {
      // 動く相手（キャラクターなど）は、毎コマ位置を測り直して追う
      if (opts.track) to = await this.point(t, opts.offset);
      const k = easeInOut(i / n);
      const b = Math.sin(Math.PI * k) * bow;
      this.cursor = {
        x: from.x + (to.x - from.x) * k + nx * b,
        y: from.y + (to.y - from.y) * k + ny * b,
      };
      await this.cap.step(() => this.sendMove(this.cursor));
    }
  }

  async press() {
    this.down = true;
    await this.cap.step(() =>
      this.cap.cdp.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        ...this.cursor,
        button: "left",
        buttons: 1,
        clickCount: 1,
      }),
    );
  }

  async release() {
    this.down = false;
    await this.cap.step(() =>
      this.cap.cdp.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        ...this.cursor,
        button: "left",
        buttons: 0,
        clickCount: 1,
      }),
    );
  }

  /** その場でクリックする。押している時間は人の操作に近い 0.1 秒 */
  async click(name?: string) {
    if (name) this.marks.push({ name, frame: this.cap.count });
    await this.press();
    await this.wait(0.1);
    await this.release();
  }

  /** ホイールでスクロールする。1 コマごとの量を緩急に沿って配る */
  async scroll(dy: number, duration: number) {
    const n = Math.max(1, sec(duration));
    let done = 0;
    for (let i = 1; i <= n; i++) {
      const target = Math.round(dy * easeInOut(i / n));
      const delta = target - done;
      done = target;
      await this.cap.step(() =>
        delta
          ? this.cap.cdp.send("Input.dispatchMouseEvent", {
              type: "mouseWheel",
              ...this.cursor,
              deltaX: 0,
              deltaY: delta,
            })
          : undefined,
      );
    }
  }

  /** 要素が止まるまで待つ（動き回るキャラクターを掴む前など）。最大 maxSec 秒 */
  async waitStill(selector: string, maxSec = 3, stillFrames = 12) {
    let prev = await this.rect(selector);
    let still = 0;
    for (let i = 0; i < sec(maxSec) && still < stillFrames; i++) {
      await this.cap.frame();
      const r = await this.rect(selector);
      still = Math.abs(r.x - prev.x) + Math.abs(r.y - prev.y) < 0.5 ? still + 1 : 0;
      prev = r;
    }
  }

  /** カーソルの真下の要素が selector の中にあるか */
  async isOver(selector: string) {
    return this.page.evaluate(
      ([sel, x, y]) =>
        !!document.elementFromPoint(x as number, y as number)?.closest(sel as string),
      [selector, this.cursor.x, this.cursor.y] as const,
    );
  }

  /** カーソルを画面の外へ出す（映像の上では消す） */
  hide() {
    this.visible = false;
  }
}
