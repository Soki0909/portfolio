/**
 * 入口の振る舞い。
 * - 背景のグリッドの印（十字）：ポインターの近くで回る。押した位置から波が広がる
 * - ロゴ：部品から組み上がる。部品に触れるとその部品が回り、しばらくして戻る
 * - 本編へ：ロゴが回りながらヘッダーの位置へ移り、ヘッダーが現れてから /home へ移る
 * 動きを減らす設定では、組み上がりや移動をせず、リンクはそのまま動く。
 */
import { assemblePieces, spinPieces } from "./site";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const TURN = "cubic-bezier(0.7, 0, 0.18, 1)";
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const turnEase = (x: number) => {
  // TURN と同じ形の近似（溜めてから滑らかに止まる）
  const t = Math.min(1, Math.max(0, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

/* ---------- 背景のグリッド ---------- */
interface Ripple {
  x: number;
  y: number;
  t0: number;
}

function createField(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  let w = 0;
  let h = 0;
  let step = 40;
  let marks: { x: number; y: number; a: number; s: number; o: number }[] = [];
  const pointer = { x: -1e4, y: -1e4, active: false };
  const ripples: Ripple[] = [];
  let raf = 0;
  let last = performance.now();
  const born = performance.now();
  let fade = 1;
  const color =
    getComputedStyle(document.documentElement).getPropertyValue("--color-fg").trim() || "#0c0c0c";

  function layout() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    step = w < 640 ? 32 : 40;
    // 中央に印が来るように並べる
    const ox = (w / 2) % step;
    const oy = (h / 2) % step;
    marks = [];
    for (let y = oy; y < h + step; y += step)
      for (let x = ox; x < w + step; x += step) marks.push({ x, y, a: 0, s: 1, o: 0 });
    kick();
  }

  function frame(now: number) {
    const dt = Math.min(64, now - last);
    last = now;
    const k = 1 - Math.exp(-dt / 110);
    const R = Math.max(160, Math.min(w, h) * 0.28);
    let busy = false;
    ctx!.clearRect(0, 0, w, h);
    ctx!.strokeStyle = color;
    ctx!.lineWidth = 1;
    const appear = reduce.matches ? 1 : (now - born) / 1;
    for (const m of marks) {
      const dx = m.x - pointer.x;
      const dy = m.y - pointer.y;
      const d = Math.hypot(dx, dy);
      const near = pointer.active ? smooth(1 - d / R) : 0;
      let extra = 0;
      let glow = 0;
      for (const r of ripples) {
        const dr = Math.hypot(m.x - r.x, m.y - r.y);
        const p = (now - r.t0 - dr / 1.4) / 640;
        if (p > 0 && p < 1) {
          extra += 90 * turnEase(p);
          glow = Math.max(glow, Math.sin(Math.PI * p));
          busy = true;
        } else if (p >= 1) extra += 90;
      }
      const ta = 45 * near + extra;
      const ts = 1 + 0.9 * near + 0.6 * glow;
      const to = 0.14 + 0.5 * near + 0.55 * glow;
      m.a += (ta - m.a) * k;
      m.s += (ts - m.s) * k;
      m.o += (to - m.o) * k;
      if (Math.abs(ta - m.a) > 0.05 || Math.abs(to - m.o) > 0.002) busy = true;
      // 最初は中央から外側へ順に現れる
      const dc = Math.hypot(m.x - w / 2, m.y - h / 2);
      const intro = reduce.matches ? 1 : smooth((appear - dc * 1.1) / 500);
      if (intro < 1) busy = true;
      const alpha = m.o * intro * fade;
      if (alpha < 0.01) continue;
      const len = 3.5 * m.s;
      const rad = (m.a * Math.PI) / 180;
      const c = Math.cos(rad) * len;
      const s = Math.sin(rad) * len;
      ctx!.globalAlpha = Math.min(1, alpha);
      ctx!.beginPath();
      ctx!.moveTo(m.x - c, m.y - s);
      ctx!.lineTo(m.x + c, m.y + s);
      ctx!.moveTo(m.x + s, m.y - c);
      ctx!.lineTo(m.x - s, m.y + c);
      ctx!.stroke();
    }
    // 終わった波は、回った角度を印に引き継いで捨てる（見た目は同じ十字）
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]!;
      if (now - r.t0 > Math.hypot(w, h) / 1.4 + 700) {
        ripples.splice(i, 1);
        for (const m of marks) m.a -= 90;
      }
    }
    raf = busy || pointer.active ? requestAnimationFrame(frame) : 0;
  }

  function kick() {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  layout();
  new ResizeObserver(layout).observe(canvas);
  return {
    move(x: number, y: number) {
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      kick();
    },
    leave() {
      pointer.active = false;
      kick();
    },
    ripple(x: number, y: number) {
      if (reduce.matches) return;
      ripples.push({ x, y, t0: performance.now() });
      kick();
    },
    fadeOut(ms: number) {
      const t0 = performance.now();
      const tick = (now: number) => {
        fade = 1 - smooth((now - t0) / ms);
        kick();
        if (fade > 0) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    reset() {
      fade = 1;
      ripples.length = 0;
      for (const m of marks) m.a = 0;
      kick();
    },
  };
}

/* ---------- ロゴの部品 ---------- */
function turnPiece(p: SVGPathElement) {
  if (reduce.matches || p.getAnimations().length > 0) return;
  const x = p.dataset.piece === "bar" ? 90 : 180;
  p.animate(
    [
      { rotate: "0deg", easing: TURN },
      { rotate: `${x}deg`, offset: 0.32 },
      { rotate: `${x}deg`, offset: 0.68, easing: TURN },
      { rotate: `${x * 2}deg` },
    ],
    { duration: 2400 },
  );
}

export function initEntrance() {
  const stage = document.querySelector<HTMLElement>("[data-stage]");
  const link = document.querySelector<HTMLAnchorElement>("[data-entrance-link]");
  const wrap = document.querySelector<HTMLElement>("[data-logo-wrap]");
  const logo = wrap?.querySelector<SVGSVGElement>("[data-kume]");
  const canvas = document.querySelector<HTMLCanvasElement>("[data-field]");
  const ghost = document.querySelector<HTMLElement>("[data-ghost-header]");
  if (!stage || !link || !wrap || !logo) return;

  const field = canvas && !reduce.matches ? createField(canvas) : null;
  const pieces = Array.from(logo.querySelectorAll<SVGPathElement>("[data-piece]"));
  let lastInput = performance.now();
  let leaving = false;

  // 組み上がり。同じタブで 2 回目以降は短くする
  const seen = (() => {
    try {
      return sessionStorage.getItem("kume-entered") === "1";
    } catch {
      return false;
    }
  })();
  assemblePieces(
    logo,
    seen ? { duration: 560, stagger: 12 } : { delay: 200, duration: 900, stagger: 40 },
  );

  /* ポインター */
  stage.addEventListener("pointermove", (e) => {
    lastInput = performance.now();
    field?.move(e.clientX, e.clientY);
    const t = e.target;
    if (t instanceof SVGPathElement && t.dataset.piece && e.pointerType === "mouse") turnPiece(t);
  });
  stage.addEventListener("pointerleave", () => field?.leave());
  stage.addEventListener("pointerdown", (e) => {
    lastInput = performance.now();
    if ((e.target as Element).closest("a")) return;
    field?.ripple(e.clientX, e.clientY);
    const t = e.target;
    if (t instanceof SVGPathElement && t.dataset.piece) turnPiece(t);
  });

  // しばらく操作がなければ、ときどき部品が一つだけ回る（触れられることの手がかり）
  setInterval(() => {
    if (leaving || document.hidden || performance.now() - lastInput < 5000) return;
    const p = pieces[Math.floor(Math.random() * pieces.length)];
    if (p) turnPiece(p);
  }, 3800);

  /* 本編へ */
  function enter(origin?: { x: number; y: number }) {
    if (leaving) return;
    if (reduce.matches || !ghost) {
      location.assign(link!.href);
      return;
    }
    leaving = true;
    try {
      sessionStorage.setItem("kume-entered", "1");
    } catch {
      /* 保存できなくても続ける */
    }
    // 組み上がりの途中なら終わらせる
    for (const p of pieces) p.getAnimations().forEach((a) => a.finish());

    const o = origin ?? { x: innerWidth / 2, y: innerHeight / 2 };
    field?.ripple(o.x, o.y);
    field?.fadeOut(700);

    ghost.style.visibility = "visible";
    const target = ghost.querySelector<SVGSVGElement>(".brand-logo");
    const from = logo!.getBoundingClientRect();
    const to = target?.getBoundingClientRect();
    const DUR = 760;

    for (const el of document.querySelectorAll<HTMLElement>("[data-fade], [data-entrance-link]")) {
      el.animate([{ opacity: 1 }, { opacity: 0, translate: "0 -8px" }], {
        duration: 220,
        easing: "cubic-bezier(0.55, 0, 0.75, 0.05)",
        fill: "forwards",
      });
    }
    // ヘッダーの文字とナビは、ロゴが着く少し前から順に現れる
    const ghostItems = ghost.querySelectorAll<HTMLElement>(".brand-name, nav li");
    ghostItems.forEach((el, i) =>
      el.animate(
        [
          { opacity: 0, translate: "0 6px" },
          { opacity: 1, translate: "0 0" },
        ],
        {
          duration: 420,
          delay: 320 + i * 45,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        },
      ),
    );

    const flights: Animation[] = [];
    if (to && from.width > 0) {
      const s = to.width / from.width;
      flights.push(
        wrap!.animate(
          [
            { transform: "none" },
            {
              transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${s})`,
            },
          ],
          { duration: DUR, easing: TURN, fill: "forwards" },
        ),
      );
    }
    flights.push(...spinPieces(logo!, { stagger: 14 }));

    Promise.all(flights.map((a) => a.finished)).then(() => {
      if (target) target.style.opacity = "1";
      wrap!.style.visibility = "hidden";
      location.assign(link!.href);
    });
  }

  link.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    e.preventDefault();
    const r = link.getBoundingClientRect();
    enter(e.detail === 0 ? undefined : { x: e.clientX || r.left, y: e.clientY || r.top });
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || event.isComposing) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // リンク等にフォーカスがあるときはブラウザ標準の動作（click）に任せる
    if (event.target instanceof Element && event.target.closest("a, button, input, textarea"))
      return;
    enter();
  });

  // 戻る操作でキャッシュから復元されたら、最初の状態に戻す
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    leaving = false;
    document.getAnimations().forEach((a) => a.cancel());
    wrap.style.visibility = "";
    ghost?.style.removeProperty("visibility");
    const target = ghost?.querySelector<SVGSVGElement>(".brand-logo");
    target?.style.removeProperty("opacity");
    field?.reset();
  });
}
