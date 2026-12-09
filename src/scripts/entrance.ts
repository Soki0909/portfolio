/**
 * 入口の振る舞い。
 * - ロゴ：部品から組み上がる（同じタブで 2 回目以降は短く）
 * - 開くボタン（または Enter キー）で /home へ進む。移るときの動き（ロゴがヘッダーの位置へ移り、
 *   本編が開く）はページ間の遷移で行う（global.css の entrance）
 * - ボタン以外の場所を押すと、押した位置から円が広がって白黒が反転する（もう一度押すと戻る）。
 *   同時に、押した位置からロゴと同じ部品（正方形・四分円・棒）が縦横に飛び出し、
 *   いちばん近い文字が一度ほどけて組み直る。遷移はしない
 * - 反転した状態で開くときは、ボタンの位置から円が広がって元の配色に戻ってから進む（ロゴの移動を元の地で見せるため。ダークモードでも同じ。#172）
 */
import { assemblePieces } from "./site";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const EASE = "cubic-bezier(0.7, 0, 0.18, 1)";
const SVG_NS = "http://www.w3.org/2000/svg";
/** ロゴの viewBox の幅と、線の太さ（1 マス）。Logo.astro と対応 */
const LOGO_W = 49.1;
const UNIT = 2.6;
/** 同時に出ている部品の上限（連打しても重くならないように） */
const MAX_LIVE = 48;
/** 同時に広がる円の上限 */
const MAX_WAVES = 6;
const WAVE_MS = 820;
const WAVE_EASE = "cubic-bezier(0.33, 0, 0.12, 1)";

/** 1 マスを 10 とした部品の形 */
const SHAPES = [
  "M0 0h10v10H0z", // 正方形
  "M0 10V0a10 10 0 0 1 10 10z", // 四分円
  "M0 0h20v10H0z", // 棒
  "M0 0h10v10H0z",
];
const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function initEntrance() {
  const link = document.querySelector<HTMLAnchorElement>("[data-entrance-link]");
  const logo = document.querySelector<SVGSVGElement>("[data-logo-wrap] [data-kume]");
  const stage = document.querySelector<HTMLElement>("[data-stage]");
  const fx = document.querySelector<HTMLElement>("[data-fx]");
  const ink = document.querySelector<HTMLElement>("[data-ink]");
  if (!link || !logo) return;

  const seen = (() => {
    try {
      return sessionStorage.getItem("kume-entered") === "1";
    } catch {
      return false;
    }
  })();
  /**
   * ロゴを部品から組み上げる。ページ間の遷移の途中で動き出すと、遷移が終わるころには組み上がっていて
   * 動きが見えない（#183）。部品をばらした状態で止めておき、遷移が終わってから動かす
   */
  let run = 0;
  const assemble = async (reveal: Promise<ViewTransition | null | undefined>) => {
    const id = ++run;
    for (const a of logo.getAnimations({ subtree: true })) a.cancel();
    const anims = assemblePieces(
      logo,
      seen ? { duration: 760, stagger: 24 } : { delay: 200, duration: 900, stagger: 36 },
    );
    if (!anims.length) return;
    for (const a of anims) a.pause();
    try {
      // 遷移の合図が来ないブラウザでも、少し待てば動き出す
      const vt = await Promise.race([reveal, wait(1500).then(() => null)]);
      await Promise.race([vt?.finished, wait(2500)]);
    } catch {
      /* 遷移が中断されても組み上げる */
    }
    // 待つあいだに組み直しが始まっていたら、古い動きは使わない
    if (id === run) for (const a of anims) a.play();
  };
  void assemble(
    (window as unknown as { __pageReveal?: Promise<ViewTransition | null> }).__pageReveal ??
      Promise.resolve(null),
  );
  // 「戻る」で保存済みの画面から戻ったときも、組み上がりから見せる
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    void assemble(
      new Promise((resolve) =>
        addEventListener("pagereveal", (r) => resolve((r as PageRevealEvent).viewTransition), {
          once: true,
        }),
      ),
    );
  });

  const leave = () => {
    try {
      sessionStorage.setItem("kume-entered", "1");
    } catch {
      /* 保存できなくても続ける */
    }
    // 組み上がりや反応の途中なら終わらせ、完成した形で移す
    for (const a of logo.getAnimations({ subtree: true })) a.finish();
  };
  // 反転しているときは、ボタンの位置から元の配色に戻してから進む
  const go = (event?: Event) => {
    if (!stage || !ink || !waves.inverted()) {
      leave();
      return;
    }
    event?.preventDefault();
    const r = link.getBoundingClientRect();
    const box = stage.getBoundingClientRect();
    waves.spread(r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top).then(() => {
      leave();
      location.assign(link.href);
    });
  };
  link.addEventListener("click", (event) => go(event));

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // リンク等にフォーカスがあるときはブラウザ標準の動作（click）に任せる
    if (event.target instanceof Element && event.target.closest("a, button, input, textarea"))
      return;
    if (waves.inverted()) {
      go(event);
      return;
    }
    leave();
    location.assign(link.href);
  });

  const waves = createWaves(stage, ink);
  if (!stage || !fx) return;
  stage.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) return;
    // リンク・ボタン（配色の切り替えなど）を押したときは反転させない
    if (event.target instanceof Element && event.target.closest("a, button, [popover]")) return;
    const box = stage.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    waves.spread(x, y);
    if (reduce.matches) return;
    const unit = (logo.getBoundingClientRect().width / LOGO_W) * UNIT;
    burst(fx, x, y, unit);
    nudgeLetter(logo, event.clientX, event.clientY);
  });
}

/**
 * 押した位置から円を広げて白黒を反転する。円は差の合成で重なるので、
 * 広がり切ったら全面の層を切り替えて円を消す（見た目は変わらない）。連打しても順に重なる。
 * 動きを減らす設定では円を広げず、その場で切り替える。
 */
function createWaves(stage: HTMLElement | null, ink: HTMLElement | null) {
  let pending = 0;
  const inverted = () => Boolean(ink?.classList.contains("is-on")) !== (pending % 2 === 1);
  const spread = (x: number, y: number): Promise<void> => {
    if (!stage || !ink) return Promise.resolve();
    if (reduce.matches) {
      ink.classList.toggle("is-on");
      return Promise.resolve();
    }
    if (pending >= MAX_WAVES) return Promise.resolve();
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const r = Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y))) + 2;
    const wave = document.createElement("span");
    wave.className = "wave";
    stage.append(wave);
    pending++;
    const anim = wave.animate(
      [
        { clipPath: `circle(0px at ${x}px ${y}px)` },
        { clipPath: `circle(${r}px at ${x}px ${y}px)` },
      ],
      { duration: WAVE_MS, easing: WAVE_EASE, fill: "forwards" },
    );
    return anim.finished.then(
      () => {
        ink.classList.toggle("is-on");
        wave.remove();
        pending--;
      },
      () => {
        wave.remove();
        pending--;
      },
    );
  };
  return { inverted, spread };
}

/** 押した位置から、部品を縦横（斜めなし）に飛ばし、90° 回して収めてから消す */
function burst(layer: HTMLElement, x: number, y: number, unit: number) {
  const live = layer.childElementCount;
  if (live > MAX_LIVE) return;
  const count = 4 + Math.floor(Math.random() * 3);
  // 4 方向を偏りなく使う
  const dirs = [...DIRS].sort(() => Math.random() - 0.5);
  for (let i = 0; i < count; i++) {
    const [dx, dy] = dirs[i % 4]!;
    const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)]!;
    const wide = shape.includes("h20");
    const svg = document.createElementNS(SVG_NS, "svg");
    const w = unit * (wide ? 2 : 1);
    svg.setAttribute("viewBox", wide ? "0 0 20 10" : "0 0 10 10");
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(unit));
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", shape);
    svg.append(path);
    layer.append(svg);

    // 同じ方向の部品は 1 マスずつ離し、格子に乗った位置で止める
    const dist = unit * (2 + Math.floor(i / 4) * 1.5 + Math.floor(Math.random() * 3));
    const ox = x - w / 2;
    const oy = y - unit / 2;
    const tx = ox + dx * dist;
    const ty = oy + dy * dist;
    const turn = (Math.random() < 0.5 ? 1 : -1) * 90 * (1 + Math.floor(Math.random() * 2));
    const anim = svg.animate(
      [
        { translate: `${ox}px ${oy}px`, rotate: "0deg", scale: 0.3, opacity: 1 },
        { translate: `${tx}px ${ty}px`, rotate: `${turn}deg`, scale: 1, opacity: 1, offset: 0.55 },
        { translate: `${tx}px ${ty}px`, rotate: `${turn}deg`, scale: 1, opacity: 1, offset: 0.8 },
        { translate: `${tx}px ${ty}px`, rotate: `${turn}deg`, scale: 0.6, opacity: 0 },
      ],
      { duration: 1100 + i * 40, delay: i * 30, easing: EASE, fill: "both" },
    );
    anim.finished.then(
      () => svg.remove(),
      () => svg.remove(),
    );
  }
}

/** いちばん近い文字を、押した位置から離れる向きに一度ほどき、組み直す */
function nudgeLetter(logo: SVGSVGElement, x: number, y: number) {
  const groups = new Map<string, SVGGraphicsElement[]>();
  for (const p of logo.querySelectorAll<SVGGraphicsElement>("[data-piece]")) {
    const key = p.closest<SVGGElement>("[data-char]")?.dataset.char ?? "";
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  let best: SVGGraphicsElement[] | undefined;
  let bestD = Infinity;
  let dirX = 0;
  let dirY = 0;
  for (const pieces of groups.values()) {
    const r = pieces
      .map((p) => {
        const b = p.getBoundingClientRect();
        return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
      })
      .reduce((a, b) => ({
        left: Math.min(a.left, b.left),
        right: Math.max(a.right, b.right),
        top: Math.min(a.top, b.top),
        bottom: Math.max(a.bottom, b.bottom),
      }));
    const cx = (r.left + r.right) / 2;
    const cy = (r.top + r.bottom) / 2;
    const d = Math.hypot(cx - x, cy - y);
    if (d < bestD) {
      bestD = d;
      best = pieces;
      // 縦横のうち、離れている方の向きに逃げる
      if (Math.abs(cx - x) > Math.abs(cy - y)) {
        dirX = Math.sign(cx - x) || 1;
        dirY = 0;
      } else {
        dirX = 0;
        dirY = Math.sign(cy - y) || 1;
      }
    }
  }
  if (!best) return;
  best.forEach((p, i) => {
    for (const a of p.getAnimations()) a.finish();
    const step = UNIT * (0.6 + (i % 2) * 0.5);
    const turn = (i % 2 === 0 ? 1 : -1) * 90;
    p.animate(
      [
        { translate: "0 0", rotate: "0deg" },
        { translate: `${dirX * step}px ${dirY * step}px`, rotate: `${turn}deg`, offset: 0.4 },
        { translate: "0 0", rotate: "0deg" },
      ],
      { duration: 720, delay: i * 30, easing: EASE },
    );
  });
}
