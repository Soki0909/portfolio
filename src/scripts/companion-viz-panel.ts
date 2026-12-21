/**
 * 経路探索の表示の操作部（#378）。画面の下に細いバーを 1 本だけ出し、凡例としくみはその上に開く。
 *
 * - バー：表示中であること、いまの判断（計画が変わったときだけ書き換える）、凡例・しくみ・閉じる。
 * - 凡例：キャンバスと同じ CSS 変数で描いた見本と短い名前。予測・探索・移動の 3 つにまとめる。
 * - しくみ：測る → 予測する → 探す → 動く。数値は scripts/companion.ts と同じ。
 * - 内部の値：しくみの中の切り替えで、文字の外形や到着時間などの技術的な詳細も描く（閲覧者ごとに覚える）。
 * 位置・大きさ・開閉の動きは Companion.astro の .buddy-viz-hud。
 */
import { TIMING } from "./companion-viz-model";

const DETAIL_STORE = "kume-buddy-viz-detail";

/** 凡例の見本（キャンバスの描き方と同じ。色は CSS の --viz-* で、キャンバスと共通） */
const SWATCH: Record<string, string> = {
  band: `<rect class="s-band" x="0" y="3" width="28" height="10"/><line class="s-edge" x1="0" y1="3.5" x2="28" y2="3.5"/><line class="s-edge" x1="0" y1="12.5" x2="28" y2="12.5"/><rect class="s-rail" x="25" y="3" width="3" height="10"/>`,
  lead: `<rect class="s-band s-faint" x="0" y="3" width="28" height="10"/><line class="s-rail-dash" x1="26.5" y1="3" x2="26.5" y2="13"/>`,
  shift: `<line class="s-rest" x1="17" y1="2.5" x2="27" y2="2.5"/><line class="s-shift" x1="22" y1="2.5" x2="22" y2="10"/><path class="s-shift-head" d="M22 15 18.5 10 25.5 10Z"/>`,
  anchor: `<line class="s-tick" x1="9" y1="6" x2="9" y2="12"/><line class="s-tick" x1="19" y1="6" x2="19" y2="12"/><line class="s-ground" x1="2" y1="12.5" x2="26" y2="12.5"/>`,
  ground: `<line class="s-ground" x1="2" y1="11.5" x2="26" y2="11.5"/>`,
  explored: `<line class="s-explored" x1="2" y1="11.5" x2="26" y2="11.5"/>`,
  tree: `<path class="s-tree" d="M3 13 Q10 0 17 9 M17 9 Q22 4 26 12"/>`,
  path: `<path class="s-path" d="M2 13 H9 Q15 -1 22 8"/><circle class="s-way" cx="22" cy="8" r="2.4"/>`,
  goal: `<circle class="s-goal" cx="14" cy="8" r="5.5"/><circle class="s-goal-dot" cx="14" cy="8" r="2"/>`,
  ghost: `<path class="s-ghost" d="M2 13 H9 Q15 -1 22 8"/>`,
  box: `<rect class="s-box" x="3" y="3" width="22" height="10"/>`,
  blocked: `<line class="s-blocked" x1="2" y1="11.5" x2="26" y2="11.5"/>`,
  flight: `<path class="s-flight" d="M2 13 Q14 -4 26 13"/>`,
  room: `<rect class="s-room" x="9" y="1" width="10" height="13"/>`,
};
const sw = (k: string) =>
  `<svg class="sw" viewBox="0 0 28 16" width="28" height="16" aria-hidden="true">${SWATCH[k]}</svg>`;
const item = (k: string, label: string) => `<li>${sw(k)}<span>${label}</span></li>`;

const LEGEND = `
  <section>
    <p class="group" id="buddy-viz-g1">予測</p>
    <ul aria-labelledby="buddy-viz-g1">
      ${item("band", "目標帯")}
      ${item("shift", "スクロールによるずれ")}
      ${item("lead", "0.4 秒先の目標帯")}
      ${item("anchor", "帯の中の目指す点")}
    </ul>
  </section>
  <section>
    <p class="group" id="buddy-viz-g2">探索</p>
    <ul aria-labelledby="buddy-viz-g2">
      ${item("ground", "足場（文字・罫線の上端）")}
      ${item("explored", "調べた足場")}
      ${item("tree", "調べた一手")}
    </ul>
  </section>
  <section>
    <p class="group" id="buddy-viz-g3">移動</p>
    <ul aria-labelledby="buddy-viz-g3">
      ${item("path", "選んだ経路と経由点")}
      ${item("goal", "行き先")}
      ${item("ghost", "前の経路")}
    </ul>
  </section>
  <section class="detail-only">
    <p class="group" id="buddy-viz-g4">内部の値</p>
    <ul aria-labelledby="buddy-viz-g4">
      ${item("box", "文字・画像の外形")}
      ${item("blocked", "上がふさがった区間")}
      ${item("room", "立つのに要る空き")}
      ${item("flight", "いま跳んでいる軌跡")}
    </ul>
  </section>`;

const HOW = `
  <ol>
    <li><b>測る</b><span>ページの<wbr>文字の<wbr>行、<wbr>罫線、<wbr>画像の<wbr>上端を<wbr>測り、<wbr>足場に<wbr>する。<wbr>頭の<wbr>上に<wbr>何も<wbr>重ならない<wbr>所にだけ<wbr>立ち止まる。</span></li>
    <li><b>予測する</b><span>画面の<wbr>中ほど（高さの<wbr>およそ&nbsp;48%）を<wbr>目標帯に<wbr>し、<wbr>スクロールの<wbr>速さに<wbr>応じて<wbr>進む<wbr>向きへ<wbr>ずらす。<wbr>続けて<wbr>スクロール<wbr>している<wbr>ときは、<wbr>0.4&nbsp;秒後に<wbr>中ほどへ<wbr>来る<wbr>所へ<wbr>先回りする。</span></li>
    <li><b>探す</b><span>足場を<wbr>点、<wbr>歩く・跳ぶ・降りるを<wbr>線と<wbr>し、<wbr>かかる<wbr>時間を<wbr>重みに<wbr>した<wbr>グラフで、<wbr>目標帯の<wbr>中の<wbr>目指す<wbr>点までの<wbr>最短時間の<wbr>経路を<wbr>探す（ダイクストラ法）。<wbr>近い<wbr>足場から<wbr>順に<wbr>到着時間を<wbr>確定し、<wbr>着くのが<wbr>遅い<wbr>足場は<wbr>調べない。</span></li>
    <li><b>動く</b><span>一手<wbr>進む<wbr>たびに<wbr>測り直して<wbr>探し直す。<wbr>急いでいる<wbr>ときや<wbr>遠回りに<wbr>なる<wbr>ときは、<wbr>探さずに<wbr>目標帯へ<wbr>直接<wbr>跳ぶ。</span></li>
  </ol>
  <label class="detail-switch">
    <input type="checkbox" data-detail />
    <span class="switch" aria-hidden="true"></span>
    内部の値も表示
  </label>`;

const CLOSE_ICON = `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 3 13 13 M13 3 3 13"/></svg>`;

export interface Panel {
  root: HTMLElement;
  /** いまの判断の一文。短い間に変わったときは、少し待ってから書き換える */
  status: (text: string) => void;
  /** 内部の値（「内部の値も表示」のときだけ見える） */
  values: (text: string) => void;
  detail: () => boolean;
  /** バーと開いた欄の高さ（キャンバスが、行き先の印を隠れない所に出すため） */
  height: () => number;
  destroy: () => void;
}

export function mountPanel(close: () => void, onDetail: (on: boolean) => void): Panel {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.createElement("aside");
  root.className = "buddy-viz-hud";
  root.setAttribute("aria-label", "キャラクターの経路探索");
  root.innerHTML = `
    <div class="sheet" id="buddy-viz-legend" role="region" aria-label="凡例">${LEGEND}</div>
    <div class="sheet" id="buddy-viz-how" role="region" aria-label="しくみ">${HOW}</div>
    <p class="vals" data-vals></p>
    <div class="bar">
      <p class="text">
        <span class="name"><svg class="mark" viewBox="0 0 20 10" width="20" height="10" aria-hidden="true"><path class="s-path" d="M1 8 Q7 -2 13 5"/><circle class="s-goal-dot" cx="16.5" cy="6.5" r="2.4"/></svg>経路探索</span>
        <span class="now" data-now></span>
      </p>
      <button type="button" class="tab" aria-expanded="false" aria-controls="buddy-viz-legend">凡例</button>
      <button type="button" class="tab" aria-expanded="false" aria-controls="buddy-viz-how">しくみ</button>
      <button type="button" class="close" aria-label="経路探索の表示を閉じる">${CLOSE_ICON}</button>
    </div>`;
  const now = root.querySelector<HTMLElement>("[data-now]")!;
  const vals = root.querySelector<HTMLElement>("[data-vals]")!;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>(".tab")];
  const check = root.querySelector<HTMLInputElement>("[data-detail]")!;

  // 開いている欄は 1 つだけ。もう一度押すと閉じる
  const sheetOf = (b: HTMLButtonElement) =>
    root.querySelector<HTMLElement>(`#${b.getAttribute("aria-controls")}`)!;
  const open = (target: HTMLButtonElement | null) => {
    for (const b of tabs) {
      const on = b === target;
      b.setAttribute("aria-expanded", String(on));
      sheetOf(b).toggleAttribute("data-open", on);
    }
  };
  for (const b of tabs)
    b.addEventListener("click", () => open(b.getAttribute("aria-expanded") === "true" ? null : b));
  root.querySelector(".close")!.addEventListener("click", close);
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    const b = tabs.find((t) => t.getAttribute("aria-expanded") === "true");
    if (!b) return;
    open(null);
    b.focus();
  };
  document.addEventListener("keydown", onKey);

  let detail = false;
  try {
    detail = localStorage.getItem(DETAIL_STORE) === "1";
  } catch {}
  const setDetail = (on: boolean) => {
    detail = on;
    check.checked = on;
    root.toggleAttribute("data-detail", on);
    try {
      if (on) localStorage.setItem(DETAIL_STORE, "1");
      else localStorage.removeItem(DETAIL_STORE);
    } catch {}
    onDetail(on);
  };
  check.addEventListener("change", () => setDetail(check.checked));
  setDetail(detail);

  // 判断の一文：短い間に何度も変わる文は、読める間隔に間引く（最後の文は必ず出す）
  let shown = "";
  let changedAt = -Infinity;
  let pending = "";
  let timer: number | undefined;
  const apply = (text: string) => {
    timer = undefined;
    if (text === shown) return;
    shown = text;
    changedAt = performance.now();
    now.textContent = text;
    if (!reduce)
      now.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 240, easing: "ease-out" });
  };
  const status = (text: string) => {
    pending = text;
    if (text === shown || timer !== undefined) return;
    const left = TIMING.statusDwell - (performance.now() - changedAt);
    if (left <= 0) apply(text);
    else timer = window.setTimeout(() => apply(pending), left);
  };

  document.body.append(root);
  return {
    root,
    status,
    values: (text) => {
      if (vals.textContent !== text) vals.textContent = text;
    },
    detail: () => detail,
    height: () => root.getBoundingClientRect().height,
    destroy: () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      root.remove();
    },
  };
}
