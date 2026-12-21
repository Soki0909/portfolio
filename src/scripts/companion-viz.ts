/**
 * キャラクターの経路探索の表示（フッターの切り替えで開く。#372、docs/design/route-viz.md）。
 *
 * キャラクターがページをどう見て動きを決めているかを、訪問者が見て分かるように描く。
 * - 予測（シアン）：目標帯と、続けてスクロールしているときの 0.4 秒先の目標帯。右端のレールと矢印で、
 *   止まっているときの中ほどからのずれを示す。帯の中の目指す点（行き先の候補）。
 * - 探索（青、細く）：足場（無彩色）、ダイクストラ法で確定した足場と、各足場へいちばん早く着く一手。
 * - 移動（青、太く）：選んだ経路と経由点、行き先（朱）。前の経路は薄くして消す。
 * - 内部の値（切り替えたときだけ）：文字・画像の外形、ふさがった区間、到着時間、立つのに要る空きなど。
 *
 * 描くのは scripts/companion.ts が実際に求めた値だけ。表示のために探索し直さない。
 * 描画は画面に固定したキャンバス 1 枚。何も変わらないフレームは描かない。足場の測定は間引く
 * （スクロール中は 0.3 秒ごと、止まっているときは 2 秒ごと）。
 */
import type { VizLive, VizProbe, VizScan, VizSeg } from "./companion";
import { PlanTracks, follow, ghostAlpha, lengthOf, statusOf, trim } from "./companion-viz-model";
import { mountPanel } from "./companion-viz-panel";

const RESCAN_MS = 300;
const IDLE_RESCAN_MS = 2000;
const ITEM_NAME: Record<string, string> = {
  box: "箱",
  flag: "旗",
  paper: "紙",
  clock: "時計",
  cup: "トロフィー",
  question: "？",
  glasses: "眼鏡",
};

type Pt = [number, number];

interface Palette {
  path: string;
  predict: string;
  goal: string;
  ground: string;
  halo: string;
  /** 目標帯の塗りの濃さ、足場の線の濃さ */
  bandA: number;
  groundA: number;
}

export function mountViz(probe: VizProbe, close: () => void) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.createElement("canvas");
  canvas.className = "buddy-viz";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d")!;
  const tracks = new PlanTracks(reduce);
  let dirty = true;
  const panel = mountPanel(close, () => (dirty = true));
  document.body.append(canvas);

  /* ---------- 色（Companion.astro の --viz-*。テーマが変わったら読み直す） ---------- */
  let pal: Palette;
  let font = "sans-serif";
  const readPalette = () => {
    const cs = getComputedStyle(panel.root);
    const v = (k: string) => cs.getPropertyValue(k).trim();
    pal = {
      path: v("--viz-path"),
      predict: v("--viz-predict"),
      goal: v("--viz-goal"),
      ground: v("--viz-ground"),
      halo: v("--viz-halo"),
      bandA: parseFloat(v("--viz-band-alpha")) || 0.08,
      groundA: parseFloat(v("--viz-ground-alpha")) || 0.35,
    };
    font = v("--font-sans") || font;
    dirty = true;
  };
  readPalette();
  const themeObserver = new MutationObserver(readPalette);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", readPalette);

  /* ---------- キャンバスの大きさ ---------- */
  let dpr = 1;
  // 描く大きさは、キャンバスが実際に表示されている大きさに合わせる。innerWidth だと PC では
  // スクロールバーの分だけ広く描いて横に縮み、右へ行くほど線が本文からずれた（最大 15px）
  let vw = innerWidth;
  let vh = innerHeight;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    vw = canvas.clientWidth || innerWidth;
    vh = canvas.clientHeight || innerHeight;
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    scanAt = -Infinity;
    dirty = true;
  };
  let scan: VizScan | null = null;
  let scanAt = -Infinity;
  let scanY = NaN;
  let lastMode = "";
  resize();
  // 窓の大きさのほか、スクロールバーの出入り・アドレスバーの伸び縮みでも表示の大きさは変わる
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  addEventListener("resize", resize);

  /* ---------- 描く道具 ---------- */
  const stroke = (pts: Pt[], sx: number, sy: number) => {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0]![0] - sx, pts[0]![1] - sy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0] - sx, pts[i]![1] - sy);
    ctx.stroke();
  };
  const hline = (x1: number, x2: number, y: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
  };
  /**
   * 同じ色・太さ・濃さの線をまとめて 1 回で描く。線ごとに stroke すると、足場が数百本ある画面では
   * 描く命令が多すぎて、Android の実機でスクロール中のフレームが落ちた（GPU の処理が倍になった）
   */
  const batch = (add: () => void) => {
    ctx.beginPath();
    add();
    ctx.stroke();
  };
  const seg = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  };
  const poly = (pts: Pt[], sx: number, sy: number) => {
    if (pts.length < 2) return;
    ctx.moveTo(pts[0]![0] - sx, pts[0]![1] - sy);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0] - sx, pts[i]![1] - sy);
  };
  const arrowHead = (x: number, y: number, dir: 1 | -1, s: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - s * 0.7, y - dir * s);
    ctx.lineTo(x + s * 0.7, y - dir * s);
    ctx.closePath();
    ctx.fill();
  };
  /** 地の色の縁取りをつけた文字（線や本文の上でも読めるように） */
  const label = (text: string, x: number, y: number, color: string, align: CanvasTextAlign) => {
    ctx.textAlign = align;
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.strokeStyle = pal.halo;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  /* ---------- 目標帯（毎フレーム、実際の値をなめらかに追う） ---------- */
  const disp = { b1: NaN, b2: NaN, l1: NaN, l2: NaN, lead: 0, rest: NaN };
  let lastT = 0;
  const smooth = (live: VizLive, now: number) => {
    const dt = Math.min(64, now - (lastT || now));
    lastT = now;
    const sy = scrollY;
    const jump = vh * 0.6;
    const k = (cur: number, target: number) => (reduce ? target : follow(cur, target, dt, jump));
    disp.b1 = k(disp.b1, live.band[0] - sy);
    disp.b2 = k(disp.b2, live.band[1] - sy);
    disp.rest = k(disp.rest, live.restMid - sy);
    const lead = live.lead;
    // 先の目標帯：続けてスクロールしているあいだだけ。現れる・消えるときは濃さだけを変える
    if (lead) {
      disp.l1 =
        Number.isFinite(disp.l1) && disp.lead > 0.05 ? k(disp.l1, lead[0] - sy) : lead[0] - sy;
      disp.l2 =
        Number.isFinite(disp.l2) && disp.lead > 0.05 ? k(disp.l2, lead[1] - sy) : lead[1] - sy;
    }
    const want = lead ? 1 : 0;
    disp.lead = reduce ? want : want + (disp.lead - want) * Math.exp(-dt / 160);
    if (Math.abs(disp.lead - want) < 0.01) disp.lead = want;
    const settled =
      Math.abs(disp.b1 - (live.band[0] - sy)) < 0.3 &&
      Math.abs(disp.b2 - (live.band[1] - sy)) < 0.3 &&
      Math.abs(disp.rest - (live.restMid - sy)) < 0.3 &&
      disp.lead === want &&
      (!lead || Math.abs(disp.l1 - (lead[0] - sy)) < 0.3);
    return settled;
  };

  const drawPrediction = (live: VizLive, narrow: boolean) => {
    const { b1, b2, rest } = disp;
    const railX = vw - 4;
    // 帯
    ctx.globalAlpha = pal.bandA;
    ctx.fillStyle = pal.predict;
    ctx.fillRect(0, b1, vw, b2 - b1);
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = pal.predict;
    ctx.lineWidth = 1;
    hline(0, vw, Math.round(b1) + 0.5);
    hline(0, vw, Math.round(b2) - 0.5);
    // 0.4 秒先の帯（破線のレールと薄い塗り）
    if (disp.lead > 0.01) {
      ctx.globalAlpha = pal.bandA * 0.6 * disp.lead;
      ctx.fillRect(0, disp.l1, vw, disp.l2 - disp.l1);
      ctx.globalAlpha = disp.lead;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(railX + 0.5, disp.l1);
      ctx.lineTo(railX + 0.5, disp.l2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // 右端のレール
    ctx.globalAlpha = 1;
    ctx.fillStyle = pal.predict;
    ctx.fillRect(railX - 1, b1, 3, b2 - b1);
    // 止まっているときの中ほど（目盛り）から、いまの目標帯の中心への矢印
    const mid = (b1 + b2) / 2;
    const to = disp.lead > 0.5 ? (disp.l1 + disp.l2) / 2 : mid;
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = pal.ground;
    ctx.lineWidth = 1.5;
    hline(vw - 16, vw - 7, Math.round(rest) + 0.5);
    if (Math.abs(to - rest) > 6) {
      const dir = to > rest ? 1 : -1;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = pal.predict;
      ctx.fillStyle = pal.predict;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(vw - 11.5, rest);
      ctx.lineTo(vw - 11.5, to - dir * 5);
      ctx.stroke();
      arrowHead(vw - 11.5, to, dir, 5);
    }
    // 名前
    ctx.globalAlpha = 1;
    ctx.font = `${narrow ? 10 : 11}px ${font}`;
    ctx.textBaseline = "alphabetic";
    label("目標帯", vw - 20, b1 + 13, pal.predict, "right");
    if (disp.lead > 0.3) {
      ctx.globalAlpha = disp.lead;
      const ly = live.vel > 0 ? disp.l2 - 5 : disp.l1 + 13;
      label("0.4 秒先", vw - 20, ly, pal.predict, "right");
      ctx.globalAlpha = 1;
    }
  };

  /** 経路の線（引いた割合 drawn まで） */
  const drawSegs = (segs: VizSeg[], sx: number, sy: number, drawn: number) => {
    const lens = segs.map((s) => lengthOf(s.pts));
    let left = lens.reduce((a, b) => a + b, 0) * drawn;
    segs.forEach((s, i) => {
      if (left <= 0) return;
      stroke(left >= lens[i]! ? s.pts : trim(s.pts, left), sx, sy);
      left -= lens[i]!;
    });
  };

  const draw = (now: number, live: VizLive) => {
    const sx = scrollX;
    const sy = scrollY;
    const narrow = vw < 640;
    const detail = panel.detail();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    ctx.globalAlpha = 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash([]);
    if (!scan) return;
    const inView = (y: number) => y >= sy - 40 && y <= sy + vh + 40;

    // 内部の値：文字・画像の外形
    if (detail) {
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = pal.ground;
      ctx.lineWidth = 1;
      batch(() => {
        for (const o of scan!.obstacles) {
          if (o.y2 < sy || o.y1 > sy + vh) continue;
          ctx.rect(o.x1 - sx + 0.5, o.y1 - sy + 0.5, o.x2 - o.x1 - 1, o.y2 - o.y1 - 1);
        }
      });
      // 落ち着いていられる範囲
      ctx.globalAlpha = 0.5;
      ctx.setLineDash([2, 4]);
      batch(() => {
        for (const yy of live.wide)
          seg(0, Math.round(yy - sy) + 0.5, vw, Math.round(yy - sy) + 0.5);
      });
      ctx.setLineDash([]);
    }

    // 予測：目標帯
    drawPrediction(live, narrow);

    // 足場：立ち止まれる区間（ふさがった区間は内部の値のときだけ）
    ctx.strokeStyle = pal.ground;
    const shown = scan.surfaces.filter((s) => !s.floor && inView(s.y));
    const yOf = (s: VizScan["surfaces"][number]) => Math.round(s.y - sy) + 0.5;
    if (detail) {
      ctx.globalAlpha = pal.groundA * 0.7;
      ctx.lineWidth = 1;
      ctx.setLineDash([1, 3]);
      batch(() => {
        for (const s of shown) seg(s.x1 - sx, yOf(s), s.x2 - sx, yOf(s));
      });
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = pal.groundA;
    for (const made of [false, true]) {
      ctx.lineWidth = made ? 2.5 : 1;
      batch(() => {
        for (const s of shown)
          if (s.made === made) for (const [a, b] of s.free) seg(a - sx, yOf(s), b - sx, yOf(s));
      });
    }

    // 予測：帯の中の目指す点（行き先の候補）。帯の外は内部の値のときだけ
    const [bb1, bb2] = live.band;
    ctx.lineWidth = 1.5;
    for (const inBand of detail ? [false, true] : [true]) {
      ctx.globalAlpha = inBand ? 0.95 : 0.4;
      ctx.strokeStyle = inBand ? pal.predict : pal.ground;
      batch(() => {
        for (const [ax, ay] of scan!.anchors)
          if (inView(ay) && (ay >= bb1 && ay <= bb2) === inBand)
            seg(ax - sx, ay - sy - 2, ax - sx, ay - sy - 8);
      });
    }

    // 置いてある物（拾いに行く先になる）
    ctx.font = `9px ${font}`;
    ctx.textBaseline = "alphabetic";
    for (const l of scan.loots) {
      if (!inView(l.y)) continue;
      const cx = l.x - sx;
      const cy = l.y - sy - 5;
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = pal.ground;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4);
      ctx.lineTo(cx + 4, cy);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx - 4, cy);
      ctx.closePath();
      ctx.stroke();
      if (detail) label(ITEM_NAME[l.item] ?? l.item, cx, cy - 7, pal.ground, "center");
    }

    // 前の経路：細く、薄くして消える
    for (const g of tracks.ghosts) {
      const a = ghostAlpha(g, now);
      ctx.globalAlpha = 0.4 * a;
      ctx.strokeStyle = pal.path;
      ctx.lineWidth = 1.5;
      drawSegs(g.route, sx, sy, 1);
      const goal = g.plan.goal;
      if (goal) {
        ctx.strokeStyle = pal.goal;
        ctx.beginPath();
        ctx.arc(goal.x - sx, goal.y - sy - 5, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const t = tracks.current;
    if (t) {
      const p = t.plan;
      // 探索：確定した足場と、各足場へいちばん早く着く一手（確定した順に灯す）
      // 灯りきったものはまとめて描き、灯っている途中のものだけ 1 本ずつ濃さを変えて描く
      ctx.strokeStyle = pal.path;
      ctx.lineWidth = 1.5;
      const lit: typeof p.explored = [];
      for (const e of p.explored) {
        if (!inView(e.y)) continue;
        const a = tracks.nodeAlpha(t, e.cost, now);
        if (a >= 1) lit.push(e);
        else if (a > 0) {
          ctx.globalAlpha = 0.55 * a;
          hline(e.x1 - sx, e.x2 - sx, Math.round(e.y - sy) + 0.5);
        }
      }
      ctx.globalAlpha = 0.55;
      batch(() => {
        for (const e of lit)
          seg(e.x1 - sx, Math.round(e.y - sy) + 0.5, e.x2 - sx, Math.round(e.y - sy) + 0.5);
      });
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      const litTree: typeof p.tree = [];
      for (const e of p.tree) {
        const a = tracks.nodeAlpha(t, e.cost, now);
        if (a >= 1) litTree.push(e);
        else if (a > 0) {
          ctx.globalAlpha = 0.5 * a;
          stroke(e.pts, sx, sy);
        }
      }
      ctx.globalAlpha = 0.5;
      batch(() => {
        for (const e of litTree) poly(e.pts, sx, sy);
      });
      ctx.setLineDash([]);
      if (detail) {
        ctx.font = `9px ${font}`;
        ctx.textBaseline = "alphabetic";
        let n = 0;
        for (const e of p.explored) {
          if (!inView(e.y) || e.x2 - e.x1 < 30 || n++ > 80) continue;
          ctx.globalAlpha = tracks.nodeAlpha(t, e.cost, now);
          label(`${e.cost.toFixed(2)} 秒`, e.x1 - sx + 2, e.y - sy + 11, pal.path, "left");
        }
      }

      // 移動：選んだ経路（太い実線。跳ぶ所は放物線）と経由点
      const drawn = tracks.drawn(t, now);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = pal.path;
      ctx.lineWidth = narrow ? 2.25 : 2.5;
      // 行き先を決めたときの経路全体（通った分も）を細く薄く、その上に残りの経路を太く
      if (t.route !== p.segs) {
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.5;
        drawSegs(t.route, sx, sy, 1);
        ctx.globalAlpha = 1;
        ctx.lineWidth = narrow ? 2.25 : 2.5;
      }
      drawSegs(p.segs, sx, sy, drawn);
      ctx.lineWidth = 1.5;
      p.waypoints.forEach((w, i) => {
        if (drawn < (i + 1) / (p.waypoints.length + 1)) return;
        ctx.fillStyle = pal.halo;
        ctx.beginPath();
        ctx.arc(w.x - sx, w.y - sy, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // 行き先（朱の輪と点）。画面の外なら、上端・下端に向きの印
      if (p.goal) {
        const gx = p.goal.x - sx;
        const gy = p.goal.y - sy - 6;
        const top = live.view.top - sy;
        ctx.fillStyle = pal.goal;
        ctx.strokeStyle = pal.goal;
        if (gy < top + 4 || gy > vh - 4) {
          const up = gy < top + 4;
          const ex = Math.min(vw - 24, Math.max(12, gx));
          const ey = up ? top + 14 : vh - panel.height() - 14;
          arrowHead(ex, ey, up ? -1 : 1, 7);
        } else {
          const k = reduce ? 1 : Math.min(1, (now - t.born) / 260);
          ctx.globalAlpha = k;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(gx, gy, 6.5 + (1 - k) * 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(gx, gy, 2.4, 0, Math.PI * 2);
          ctx.fill();
          if (detail && p.cost !== null) {
            ctx.font = `9px ${font}`;
            label(`${p.cost.toFixed(2)} 秒`, gx, gy - 11, pal.goal, "center");
          }
        }
      }
    }

    // 内部の値：いま跳んでいる軌跡と、立つのに要る空き
    if (detail) {
      const f = live.flight;
      if (f && (now - f.at) / 1000 < f.T + 0.6) {
        const g = (2 * (f.y0 - f.apexY)) / (f.t1 * f.t1 || 1);
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = pal.ground;
        ctx.lineWidth = 1;
        ctx.setLineDash([1, 3]);
        const pts: Pt[] = [];
        for (let i = 0; i <= 24; i++) {
          const tt = (f.T * i) / 24;
          pts.push([f.x0 + ((f.tx - f.x0) * tt) / f.T, f.y0 - g * f.t1 * tt + 0.5 * g * tt * tt]);
        }
        stroke(pts, sx, sy);
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = pal.ground;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(live.x - live.body / 2 - sx, live.y - live.head - sy, live.body, live.head);
      ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- 毎フレーム ---------- */
  let raf = 0;
  let sig = "";
  let valsAt = 0;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    const live = probe.live();
    // 足場の測定：スクロールしたとき・着地したときは 0.3 秒ごと、ほかは 2 秒ごと
    const scrolled = Math.abs(scrollY - scanY) > 2;
    const landed = lastMode !== live.mode;
    lastMode = live.mode;
    if (now - scanAt > (scrolled || landed ? RESCAN_MS : IDLE_RESCAN_MS)) {
      scanAt = now;
      scanY = scrollY;
      try {
        scan = probe.scan();
      } catch {
        scan = null;
      }
      dirty = true;
    }
    if (tracks.update(live.plan, now)) dirty = true;
    tracks.prune(now);
    panel.status(statusOf(live.plan, live.intent));
    if (panel.detail() && now - valsAt > 250) {
      valsAt = now;
      const n = scan?.surfaces.length ?? 0;
      const shift = Math.round((live.band[0] + live.band[1]) / 2 - live.restMid);
      // 項目の中では折らない（「確定／0 本」と分かれないように）。折るのは項目の区切りだけ
      const items = [
        `${live.mode}${live.phase ? ` / ${live.phase}` : ""}`,
        `${Math.round(live.vel)} px/秒`,
        `帯のずれ ${shift} px`,
        `足場 ${n} 本`,
        `確定 ${live.plan?.explored.length ?? 0} 本`,
      ];
      panel.values(items.map((s) => s.replaceAll(" ", "\u00a0")).join(" · "));
    }
    const settled = smooth(live, now);
    const next = `${scrollX},${scrollY},${Math.round(live.x)},${Math.round(live.y)}`;
    // 何も変わらないフレームは描かない
    if (!dirty && next === sig && settled && !tracks.busy(now) && !(panel.detail() && live.flight))
      return;
    dirty = false;
    sig = next;
    draw(now, live);
  };
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", resize);
    sizeObserver.disconnect();
    themeObserver.disconnect();
    scheme.removeEventListener("change", readPalette);
    panel.destroy();
    canvas.remove();
  };
}
