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
  /** カーソルの下の要素の CSS の cursor（auto は default 扱い）。サイトが指定した形をそのまま描く */
  kind: string;
  /** 追っている要素の箱（follow で指定した名前ごと） */
  boxes?: Record<string, Rect | null>;
  /** ページの様子：スクロール位置と、キャラクターの持ち物・台詞（編集で場面を探すため） */
  page?: PageInfo;
};

export type PageInfo = { scrollY: number; maxY: number; holding: string; say: string };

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
  private kind = "default";
  private boxes: Record<string, Rect | null> = {};
  private info: PageInfo | undefined;
  private followed: Record<string, string> = {};

  constructor(cap: Capture, start: Point) {
    this.cap = cap;
    this.cursor = { ...start };
    cap.probe = () => this.probe();
    cap.onFrame = () => {
      const boxes = Object.keys(this.followed).length ? { boxes: { ...this.boxes } } : {};
      this.states.push({
        ...this.cursor,
        down: this.down,
        visible: this.visible,
        url: this.url,
        kind: this.kind,
        ...boxes,
        ...(this.info ? { page: { ...this.info } } : {}),
      });
    };
  }

  /**
   * 撮ったコマの時点のページを測る。カーソルの下の要素から親へたどり、最初に指定のある cursor を使う。
   * 遷移の途中などで測れないときは、直前の値を使う
   */
  private async probe() {
    try {
      const r = await this.page.evaluate(
        ([x, y, follow]) => {
          let el = document.elementFromPoint(x as number, y as number);
          let kind = "default";
          while (el) {
            const c = getComputedStyle(el).cursor;
            if (c && c !== "auto") {
              kind = c;
              break;
            }
            el = el.parentElement;
          }
          const boxes: Record<
            string,
            { x: number; y: number; width: number; height: number } | null
          > = {};
          for (const [name, sel] of Object.entries(follow as Record<string, string>)) {
            const e = document.querySelector(sel);
            const b = e?.getBoundingClientRect();
            boxes[name] =
              b && b.width > 0 ? { x: b.x, y: b.y, width: b.width, height: b.height } : null;
          }
          const c = document.querySelector<HTMLElement>("[data-companion]");
          const info = {
            scrollY: scrollY,
            maxY: document.documentElement.scrollHeight - innerHeight,
            holding: c?.dataset.holding ?? "",
            say: c?.querySelector("[data-say]")?.textContent ?? "",
          };
          return { kind, boxes, info };
        },
        [this.cursor.x, this.cursor.y, this.followed] as const,
      );
      this.kind = r.kind;
      this.boxes = r.boxes;
      this.info = r.info;
    } catch {
      // 遷移の途中など。直前の値のまま
    }
  }

  /** 要素の箱を毎コマ記録する（カメラで追うため） */
  follow(name: string, selector: string) {
    this.followed[name] = selector;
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

  /** 弧をふくらませる向き。移動のたびに左右を入れ替え、同じ癖が続かないようにする */
  private bend = 1;

  /**
   * カーソルを動かす。agent-screenplay（MIT）の動かし方にならう：
   * 緩急は最小躍度（10-15-6 の 5 次式）、経路は 2 次ベジェのゆるい弧（距離の 12%、最大 80px）、
   * 所要時間は距離から 0.42〜1.05 秒
   */
  async moveTo(
    t: Target,
    opts: { duration?: number; offset?: Point; bow?: number; track?: boolean } = {},
  ) {
    let to = await this.point(t, opts.offset);
    const from = { ...this.cursor };
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const duration =
      opts.duration ?? (dist < 4 ? 0.15 : Math.min(1.05, Math.max(0.42, 0.38 + dist / 1700)));
    const n = Math.max(1, sec(duration));
    const arc = (opts.bow ?? Math.min(80, dist * 0.12)) * this.bend;
    this.bend = -this.bend;
    this.visible = true;
    for (let i = 1; i <= n; i++) {
      // 動く相手（キャラクターなど）は、毎コマ位置を測り直して追う
      if (opts.track) to = await this.point(t, opts.offset);
      const u = i / n;
      const e = u * u * u * (10 - 15 * u + 6 * u * u);
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const c = {
        x: (from.x + to.x) / 2 - (dy / len) * arc,
        y: (from.y + to.y) / 2 + (dx / len) * arc,
      };
      const a = 1 - e;
      this.cursor = {
        x: a * a * from.x + 2 * a * e * c.x + e * e * to.x,
        y: a * a * from.y + 2 * a * e * c.y + e * e * to.y,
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

  /**
   * 一定の速さで流れるようにスクロールする（スーっと）。始めと終わりの ramp 秒だけ滑らかに速さを
   * 上げ下げし、あいだは等速。scroll() のように一気に動かさないので、キャラクターがついてくる様子が見える。
   * 終わりだけ長く減速したいときは rampOut を渡す（省くと ramp と同じ）
   */
  async glide(dy: number, duration: number, ramp = 0.5, rampOut = ramp) {
    const n = Math.max(1, sec(duration));
    const r = Math.min(sec(ramp), Math.floor(n / 2));
    const ro = Math.min(sec(rampOut), n - r);
    // 速さの形：smoothstep で上がり、等速、smoothstep で下がる。合計が dy になるよう正規化する
    const shape = (i: number) => {
      const up = r ? Math.min(1, (i + 0.5) / r) : 1;
      const down = ro ? Math.min(1, (n - i - 0.5) / ro) : 1;
      const s = (t: number) => t * t * (3 - 2 * t);
      return s(Math.min(up, down));
    };
    const w = Array.from({ length: n }, (_, i) => shape(i));
    const sum = w.reduce((a, b) => a + b, 0);
    let acc = 0;
    let done = 0;
    for (let i = 0; i < n; i++) {
      acc += (dy * w[i]!) / sum;
      const delta = Math.round(acc) - done;
      done += delta;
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

  /** 直近のコマのページの様子 */
  get pageInfo() {
    return this.info;
  }

  /** 条件を満たすまで 1 コマずつ進める（キャラクターの持ち替え・台詞を待つ）。満たしたら true */
  async until(test: (p: PageInfo) => boolean, maxSec: number) {
    for (let i = 0; i < sec(maxSec); i++) {
      if (this.info && test(this.info)) return true;
      await this.cap.frame();
    }
    return !!this.info && test(this.info);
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
