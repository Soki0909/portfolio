/**
 * 相棒の経路探索の可視化（エンジニア向けのおまけ）。フッターの切り替えで表示する。
 *
 * - 測った足場（立ち止まれる区間は実線、上に文字などが重なる区間は点線）と、文字などの外形
 * - 目指す点（□）と、探索で確定した足場までの時間（秒）
 * - 目標帯（画面の中ほど）と、落ち着いていられる範囲
 * - 最短経路（歩く＝実線、跳ぶ＝破線の放物線）と行き先（◎）、いま跳んでいる放物線
 * - 相棒が立ち止まるのに要る空き
 *
 * 描画は画面に固定したキャンバス 1 枚（白で描き、mix-blend-mode: difference で地の色を反転）。
 * 足場の測定と探索は重いので、間引いて行う（スクロール中は 0.3 秒ごと）。
 */
import type { VizLive, VizProbe, VizScan } from "./companion";

const RESCAN_MS = 300;
const ITEM_NAME: Record<string, string> = {
  box: "箱",
  flag: "旗",
  paper: "紙",
  clock: "時計",
  cup: "トロフィー",
  question: "？",
  glasses: "眼鏡",
};

export function mountViz(probe: VizProbe, close: () => void) {
  const canvas = document.createElement("canvas");
  canvas.className = "buddy-viz";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d")!;

  const hud = document.createElement("aside");
  hud.className = "buddy-viz-hud";
  hud.setAttribute("aria-label", "相棒の経路探索");
  hud.innerHTML = `
    <header>
      <span class="title"><span class="live" aria-hidden="true"></span>経路探索</span>
      <button type="button" class="close" aria-label="経路探索の表示を閉じる">×</button>
    </header>
    <dl>
      <dt>状態</dt><dd data-k="state"></dd>
      <dt>判断</dt><dd data-k="intent"></dd>
      <dt>経路</dt><dd data-k="path"></dd>
      <dt>見込み</dt><dd data-k="lead"></dd>
      <dt class="more">足場</dt><dd class="more" data-k="graph"></dd>
      <dt class="more">探索</dt><dd class="more" data-k="search"></dd>
    </dl>
    <details>
      <summary>凡例</summary>
      <ul>
        <li><i class="k-free"></i>立ち止まれる足場</li>
        <li><i class="k-blocked"></i>上がふさがった足場</li>
        <li><i class="k-box"></i>文字・画像の外形</li>
        <li><i class="k-anchor"></i>目指す点</li>
        <li><i class="k-walk"></i>これから歩く・走る</li>
        <li><i class="k-arc"></i>これから跳ぶ（見込みの放物線）</li>
        <li><i class="k-flight"></i>いま跳んでいる軌跡</li>
        <li><i class="k-band"></i>目標帯（スクロールの速さで先回りする）</li>
      </ul>
      <p>線は、相棒が実際に選んだ動きだけ。行き先は丸で示す。足場の数字は、経路を探したときの到着までの見積もり時間（秒。ダイクストラ法）。</p>
    </details>`;
  hud.querySelector(".close")!.addEventListener("click", close);
  const field = (k: string) => hud.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
  const F = {
    state: field("state"),
    intent: field("intent"),
    graph: field("graph"),
    search: field("search"),
    path: field("path"),
    lead: field("lead"),
  };
  document.body.append(canvas, hud);

  let scan: VizScan | null = null;
  let scanAt = -Infinity;
  let scanY = NaN;
  let lastMode = "";
  let raf = 0;
  let hudAt = 0;
  let dpr = 1;
  let font = "sans-serif";
  try {
    font = getComputedStyle(document.documentElement).getPropertyValue("--font-sans") || font;
  } catch {}

  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
  };
  resize();
  addEventListener("resize", resize);

  /** 白（反転で、白地では黒・黒地では白に見える）の濃さ */
  const ink = (a: number) => `rgba(255,255,255,${a})`;

  const line = (pts: [number, number][], sx: number, sy: number) => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px - sx, py - sy) : ctx.moveTo(px - sx, py - sy)));
    ctx.stroke();
  };
  const arrow = (pts: [number, number][], sx: number, sy: number) => {
    const n = pts.length;
    if (n < 2) return;
    const [ax, ay] = pts[n - 2]!;
    const [bx, by] = pts[n - 1]!;
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 0.5) return;
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    const s = 6;
    ctx.beginPath();
    ctx.moveTo(bx - sx, by - sy);
    ctx.lineTo(bx - sx - ux * s - uy * s * 0.6, by - sy - uy * s + ux * s * 0.6);
    ctx.lineTo(bx - sx - ux * s + uy * s * 0.6, by - sy - uy * s - ux * s * 0.6);
    ctx.closePath();
    ctx.fill();
  };

  const draw = (now: number, live: VizLive) => {
    const sx = scrollX;
    const sy = scrollY;
    const vw = innerWidth;
    const vh = innerHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    if (!scan) return;
    const inView = (y: number) => y >= sy - 40 && y <= sy + vh + 40;
    ctx.lineCap = "butt";
    ctx.textBaseline = "alphabetic";

    // 文字・画像などの外形
    ctx.fillStyle = ink(0.05);
    ctx.strokeStyle = ink(0.14);
    ctx.lineWidth = 1;
    for (const o of scan.obstacles) {
      if (o.y2 < sy || o.y1 > sy + vh) continue;
      ctx.fillRect(o.x1 - sx, o.y1 - sy, o.x2 - o.x1, o.y2 - o.y1);
    }

    // 目標帯と、落ち着いていられる範囲（右端の目盛り＋横の補助線）
    const [b1, b2] = scan.band;
    const [w1, w2] = scan.wide;
    ctx.setLineDash([2, 4]);
    ctx.strokeStyle = ink(0.22);
    for (const yy of [w1, w2])
      line(
        [
          [sx, yy],
          [sx + vw, yy],
        ],
        sx,
        sy,
      );
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = ink(0.45);
    for (const yy of [b1, b2])
      line(
        [
          [sx, yy],
          [sx + vw, yy],
        ],
        sx,
        sy,
      );
    ctx.setLineDash([]);
    ctx.fillStyle = ink(0.18);
    ctx.fillRect(vw - 5, w1 - sy, 3, w2 - w1);
    ctx.fillStyle = ink(0.75);
    ctx.fillRect(vw - 5, b1 - sy, 3, b2 - b1);
    ctx.font = `10px ${font}`;
    ctx.textAlign = "right";
    ctx.fillStyle = ink(0.7);
    ctx.fillText("目標帯", vw - 10, b1 - sy + 12);
    // スクロールの速さから見込んだ先回り：止まっているときの中心から、いまの中心への矢印
    if (Math.abs(scan.lead) > 3) {
      const c = (b1 + b2) / 2 - sy;
      const c0 = c - scan.lead;
      ctx.strokeStyle = ink(0.75);
      ctx.lineWidth = 1.5;
      line(
        [
          [sx + vw - 14, sy + c0],
          [sx + vw - 14, sy + c],
        ],
        sx,
        sy,
      );
      ctx.fillStyle = ink(0.75);
      arrow(
        [
          [sx + vw - 14, sy + c0],
          [sx + vw - 14, sy + c],
        ],
        sx,
        sy,
      );
      ctx.fillText(
        `先回り ${scan.lead > 0 ? "↓" : "↑"}${Math.round(Math.abs(scan.lead))}px`,
        vw - 20,
        c + 4,
      );
    }
    ctx.fillStyle = ink(0.4);
    ctx.fillText("落ち着ける範囲", vw - 10, w1 - sy + 12);

    // 足場
    let labels = 0;
    for (const s of scan.surfaces) {
      if (s.floor || !inView(s.y)) continue;
      ctx.lineWidth = 1;
      ctx.setLineDash([1, 3]);
      ctx.strokeStyle = ink(s.cost !== undefined ? 0.5 : 0.28);
      line(
        [
          [s.x1, s.y + 0.5],
          [s.x2, s.y + 0.5],
        ],
        sx,
        sy,
      );
      ctx.setLineDash([]);
      ctx.lineWidth = s.made ? 3 : s.cost !== undefined ? 2 : 1.5;
      ctx.strokeStyle = ink(s.cost !== undefined ? 0.85 : 0.5);
      for (const [a, b] of s.free)
        line(
          [
            [a, s.y + 0.5],
            [b, s.y + 0.5],
          ],
          sx,
          sy,
        );
      if (s.cost !== undefined && s.x2 - s.x1 > 30 && labels < 80) {
        labels++;
        ctx.font = `9px ${font}`;
        ctx.textAlign = "left";
        ctx.fillStyle = ink(0.6);
        ctx.fillText(s.cost.toFixed(2), s.x1 - sx + 1, s.y - sy + 11);
      }
    }

    // 目指す点
    ctx.lineWidth = 1;
    for (const [ax, ay] of scan.anchors) {
      if (!inView(ay)) continue;
      const g = scan.plan?.goal;
      const isGoal = !!g && Math.abs(g.x - ax) < 1 && Math.abs(g.y - ay) < 1;
      ctx.strokeStyle = ink(0.85);
      ctx.fillStyle = ink(isGoal ? 1 : 0);
      ctx.beginPath();
      ctx.rect(ax - sx - 3, ay - sy - 7, 6, 6);
      ctx.fill();
      ctx.stroke();
    }

    // 置いてある物
    ctx.font = `9px ${font}`;
    ctx.textAlign = "center";
    for (const l of scan.loots) {
      if (!inView(l.y)) continue;
      const cx = l.x - sx;
      const cy = l.y - sy - 4;
      ctx.strokeStyle = ink(0.7);
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx + 5, cy);
      ctx.lineTo(cx, cy + 5);
      ctx.lineTo(cx - 5, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = ink(0.6);
      ctx.fillText(ITEM_NAME[l.item] ?? l.item, cx, cy - 8);
    }

    // これからの動き（相棒が選んだ計画。歩く所は実線、跳ぶ所は見込みの放物線を細い破線で）
    const plan = scan.plan;
    const flow = -(now / 40) % 16;
    ctx.lineJoin = "round";
    ctx.strokeStyle = ink(1);
    ctx.fillStyle = ink(1);
    for (const seg of plan?.segs ?? []) {
      ctx.lineWidth = seg.kind === "arc" ? 1.5 : 2;
      ctx.setLineDash(seg.kind === "arc" ? [4, 4] : []);
      ctx.lineDashOffset = flow;
      line(seg.pts, sx, sy);
      ctx.setLineDash([]);
      if (seg.kind === "arc") arrow(seg.pts, sx, sy);
    }
    ctx.lineDashOffset = 0;
    if (plan?.goal) {
      const gx = plan.goal.x - sx;
      const gy = plan.goal.y - sy - 4;
      const pulse = 7 + Math.sin(now / 240) * 1.5;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(gx, gy, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gx, gy, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `9px ${font}`;
      ctx.textAlign = "center";
      ctx.fillText("行き先", gx, gy - 12);
    }

    // いま跳んでいる放物線（着地のあと少しだけ残す）
    const f = live.flight;
    if (f) {
      const age = (now - f.at) / 1000;
      const fade = Math.max(0, 1 - Math.max(0, age - f.T) / 0.6);
      if (fade > 0) {
        const g = (2 * (f.y0 - f.apexY)) / (f.t1 * f.t1 || 1);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = ink(fade);
        ctx.beginPath();
        for (let i = 0; i <= 24; i++) {
          const t = (f.T * i) / 24;
          const px = f.x0 + ((f.tx - f.x0) * t) / f.T - sx;
          const py = f.y0 - g * f.t1 * t + 0.5 * g * t * t - sy;
          if (i) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        const ax = f.x0 + ((f.tx - f.x0) * f.t1) / f.T - sx;
        ctx.fillStyle = ink(0.8 * fade);
        ctx.font = `9px ${font}`;
        ctx.textAlign = "center";
        ctx.fillRect(ax - 3, f.apexY - sy - 0.5, 6, 1);
        ctx.fillText("頂点", ax, f.apexY - sy - 5);
      }
    }

    // 相棒が立ち止まるのに要る空き
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 2]);
    ctx.strokeStyle = ink(0.55);
    ctx.strokeRect(live.x - live.body / 2 - sx, live.y - live.head - sy, live.body, live.head);
    ctx.setLineDash([]);
  };

  const fmtVel = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(Math.round(v))} px/s`;
  const updateHud = (live: VizLive) => {
    if (!scan) return;
    const p = scan.plan;
    F.state.textContent = `${live.mode}${live.phase ? ` / ${live.phase}` : ""}`;
    F.intent.textContent = p?.how || live.intent || "落ち着いている";
    F.path.textContent = !p
      ? "なし（落ち着いている）"
      : p.cost !== null
        ? `探索した最短経路：${p.steps} 手・${p.cost.toFixed(2)} 秒`
        : "目指す点へ直接跳ぶ";
    F.lead.textContent =
      Math.abs(scan.lead) > 3
        ? `スクロール ${fmtVel(scan.vel)} → 目標帯を${scan.lead > 0 ? "下" : "上"}へ ${Math.round(Math.abs(scan.lead))}px`
        : "スクロールなし（画面の中ほど）";
    const n = scan.surfaces.length;
    F.graph.textContent = `${n} 本（外形 ${scan.obstacles.length}）`;
    F.search.textContent = p?.explored.length ? `${p.explored.length} / ${n} ノードを確定` : "—";
  };

  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const live = probe.live();
    const scrolled = Math.abs(scrollY - scanY) > 2;
    const landed = lastMode !== live.mode;
    lastMode = live.mode;
    if (now - scanAt > (scrolled || landed ? RESCAN_MS : RESCAN_MS * 2)) {
      scanAt = now;
      scanY = scrollY;
      try {
        scan = probe.scan();
      } catch {
        scan = null;
      }
    }
    draw(now, live);
    if (now - hudAt > 150) {
      hudAt = now;
      updateHud(live);
    }
  };
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", resize);
    canvas.remove();
    hud.remove();
  };
}
