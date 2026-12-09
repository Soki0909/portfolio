/**
 * 全ページ共通の小さな振る舞い。情報の表示には関係せず、なくても全ページが読める。
 * - 画面に入った要素の出現（data-reveal）
 * - スクロール後のヘッダーの下線
 * ページ間遷移の方向と共有要素は、描画前に動く必要があるため BaseLayout のインラインスクリプトで扱う。
 */

import { initCompanion } from "./companion";

const reduce = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- 出現 ---------- */
function initReveal() {
  const targets = document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)");
  if (targets.length === 0) return;
  // 同じ親の中では順番に少しずつ遅らせる
  const counters = new WeakMap<Element, number>();
  for (const el of targets) {
    const parent = el.parentElement ?? document.body;
    const i = counters.get(parent) ?? 0;
    counters.set(parent, i + 1);
    el.style.setProperty("--reveal-i", String(Math.min(i, 8)));
  }
  if (reduce.matches || !("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-in"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-in");
        io.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -6% 0px" },
  );
  targets.forEach((el) => io.observe(el));
}

/** 決まった値を返す疑似乱数（毎回同じ散らばり方にする） */
function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 部品を、その場で回転させながら左から順に組み上げる。
 * 縦横に 1〜2 マスだけずらした位置から、90° 回った状態で入る（斜めには動かさない）。
 */
export function assemblePieces(
  svg: Element,
  { delay = 0, duration = 820, stagger = 34, spread = 2, seed = 7 } = {},
) {
  if (reduce.matches) return [];
  const pieces = Array.from(svg.querySelectorAll<SVGPathElement>("[data-piece]"));
  // 左端の位置で並べ替え、左から順に入る
  const order = pieces
    .map((p) => ({ p, x: p.getBBox().x }))
    .sort((a, b) => a.x - b.x)
    .map((o) => o.p);
  const rand = seeded(seed);
  return order.map((p, i) => {
    const horizontal = rand() < 0.5;
    const dist = (1 + Math.floor(rand() * spread)) * (rand() < 0.5 ? -1 : 1);
    const turn = rand() < 0.5 ? 90 : -90;
    const from = horizontal ? `${dist}px 0` : `0 ${dist}px`;
    return p.animate(
      [
        { translate: from, rotate: `${turn}deg`, scale: 0.5, opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { translate: "0 0", rotate: "0deg", scale: 1, opacity: 1 },
      ],
      {
        duration,
        delay: delay + i * stagger,
        easing: "cubic-bezier(0.7, 0, 0.18, 1)",
        fill: "backwards",
      },
    );
  });
}

function initAssemble() {
  const svgs = document.querySelectorAll("[data-assemble]");
  if (svgs.length === 0 || reduce.matches || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        assemblePieces(e.target, { seed: Number((e.target as HTMLElement).dataset.assemble) || 7 });
      }
    },
    { threshold: 0.6 },
  );
  svgs.forEach((s) => io.observe(s));
  // トロフィーなど、押すとその場で組み直る印（遷移はしない）
  for (const s of document.querySelectorAll<SVGElement>(".trophy[data-assemble]")) {
    s.addEventListener("pointerdown", () => {
      for (const a of s.getAnimations({ subtree: true })) a.cancel();
      assemblePieces(s, { duration: 640, stagger: 40, seed: Math.floor(Math.random() * 1000) });
    });
  }
}

/* ---------- 既存アイコン（眼鏡） ---------- */
function initGlasses() {
  for (const box of document.querySelectorAll<HTMLElement>("[data-glasses]")) {
    const svg = box.querySelector("svg");
    if (!svg) continue;
    const parts = Array.from(svg.querySelectorAll<SVGPathElement>("[data-part]"));

    // 画面に入ったら、ブリッジから外側へ組み上げる
    if (!reduce.matches && "IntersectionObserver" in window) {
      const from: Record<string, string> = {
        bridge: "0 0",
        "lens-left": "-60px 30px",
        "lens-right": "60px -30px",
        "temple-top": "-40px -70px",
        plug: "90px -55px",
      };
      const order = ["bridge", "lens-left", "lens-right", "temple-top", "plug"];
      parts.forEach((p) => (p.style.opacity = "0"));
      const io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          io.disconnect();
          for (const p of parts) {
            const name = p.dataset.part ?? "";
            const i = order.indexOf(name);
            p.style.opacity = "";
            p.animate(
              [
                { transform: `translate(${(from[name] ?? "0 0").replace(" ", ", ")})`, opacity: 0 },
                { transform: "translate(0, 0)", opacity: 1 },
              ],
              {
                duration: 820,
                delay: 120 + i * 90,
                easing: "cubic-bezier(0.7, 0, 0.18, 1)",
                fill: "backwards",
              },
            );
          }
        },
        { threshold: 0.4 },
      );
      io.observe(box);
    }

    // ポインターの位置で部品をわずかにずらす（奥行き）
    if (!reduce.matches) {
      let frame = 0;
      addEventListener(
        "pointermove",
        (e) => {
          if (e.pointerType !== "mouse" || frame) return;
          frame = requestAnimationFrame(() => {
            frame = 0;
            const r = box.getBoundingClientRect();
            if (r.bottom < 0 || r.top > innerHeight) return;
            const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth;
            const dy = (e.clientY - (r.top + r.height / 2)) / innerHeight;
            box.style.setProperty("--px", (dx * 14).toFixed(2));
            box.style.setProperty("--py", (dy * 14).toFixed(2));
          });
        },
        { passive: true },
      );
    }
  }
}

/* ---------- ヘッダー ---------- */
function initHeader() {
  const update = () => document.documentElement.classList.toggle("is-scrolled", scrollY > 8);
  update();
  addEventListener("scroll", update, { passive: true });
}

/* ---------- 印刷 ---------- */
// 印刷では、出現や組み上がりの途中の形を残さない（#190）
function initPrint() {
  addEventListener("beforeprint", () => {
    for (const el of document.querySelectorAll("[data-reveal], .chart, .section-heading"))
      el.classList.add("is-in");
    for (const a of document.getAnimations()) {
      try {
        a.finish();
      } catch {
        // 終わりのない動きは止めない
      }
    }
    for (const p of document.querySelectorAll<SVGElement>("[data-glasses] [data-part]"))
      p.style.opacity = "";
  });
}

initHeader();
initPrint();
initReveal();
initAssemble();
initGlasses();
initCompanion();
