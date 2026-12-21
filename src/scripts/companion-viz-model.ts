/**
 * 経路探索の表示（scripts/companion-viz.ts）の、表示用の状態。DOM に触れない純粋な部分（#372）。
 *
 * 内部の更新（計画は一歩ごと、足場の測定は 0.3 秒ごと）と、表示の更新（毎フレーム）を分ける。
 * - 新しい探索の結果は、確定した足場を確定した順（到着時間の短い順）に灯し、続いて経路を引く。
 * - 同じ行き先へ一歩進んで探し直しただけなら、灯し直さない（ちらつかせない）。
 * - 行き先が変わる・落ち着くと、それまでの経路を「前の経路」として少し残し、薄くして消す。
 * どれも探索が実際に求めた値だけを描く。順番も実際に確定した順で、行っていない探索は描かない。
 */
import type { VizPlan, VizSeg } from "./companion";

export const TIMING = {
  /** 確定した足場を灯しきるまで（ms） */
  reveal: 360,
  /** 1 つの足場が灯るまで（ms） */
  nodeFade: 140,
  /** 経路を引きはじめから引ききるまで（ms） */
  draw: 320,
  /** 前の経路をそのままの濃さで残す時間と、消えるまでの時間（ms） */
  ghostHold: 1200,
  ghostFade: 1800,
  /** 前の経路をいくつまで残すか */
  maxGhosts: 2,
  /** 判断の一文を書き換える間隔の下限（ms。短い間に何度も変わる文を読めるように） */
  statusDwell: 650,
  /** 目標帯がスクロールに追いつく時定数（ms） */
  follow: 110,
} as const;

/** 同じ行き先へ向かう計画か（一歩進んで探し直しただけ） */
export const sameGoal = (a: VizPlan | null | undefined, b: VizPlan | null | undefined) =>
  !!a?.goal && !!b?.goal && Math.abs(a.goal.x - b.goal.x) < 6 && Math.abs(a.goal.y - b.goal.y) < 3;

export interface Track {
  plan: VizPlan;
  /** 灯しはじめた時刻 */
  born: number;
  /**
   * この行き先を決めたときの経路全体。一歩ごとに探し直すと計画は残りの分だけになるので、
   * 通った分を薄く描き、移動を終えたら前の経路として残すために覚えておく
   */
  route: VizSeg[];
  /** 前の経路になった時刻 */
  ended: number | null;
}

export const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** いまの経路と前の経路 */
export class PlanTracks {
  current: Track | null = null;
  ghosts: Track[] = [];
  constructor(private readonly instant = false) {}

  /** 計画が変わったら記録を更新する。変わったら true */
  update(plan: VizPlan | null, now: number) {
    if (plan === (this.current?.plan ?? null)) return false;
    const prev = this.current;
    if (plan && prev && sameGoal(prev.plan, plan)) {
      // 同じ行き先：灯した状態のまま、新しい探索の値に差し替える
      this.current = { plan, born: prev.born, ended: null, route: prev.route };
      return true;
    }
    if (prev && prev.route.length) this.ghosts.unshift({ ...prev, ended: now });
    this.ghosts = this.ghosts.slice(0, TIMING.maxGhosts);
    this.current = plan ? { plan, born: now, ended: null, route: plan.segs } : null;
    return true;
  }

  /** 消えきった前の経路を捨てる */
  prune(now: number) {
    this.ghosts = this.ghosts.filter((g) => ghostAlpha(g, now) > 0);
  }

  /** 確定した足場の灯り具合（0〜1）。到着時間の短い順に灯る */
  nodeAlpha(t: Track, cost: number, now: number) {
    if (this.instant) return 1;
    const max = t.plan.explored.at(-1)?.cost || 1;
    const at = t.born + TIMING.reveal * (cost / max);
    return ease((now - at) / TIMING.nodeFade);
  }

  /** 経路を引いた割合（0〜1）。確定した足場を灯したあとに引く */
  drawn(t: Track, now: number) {
    if (this.instant) return 1;
    const start = t.born + (t.plan.explored.length ? TIMING.reveal * 0.6 : 0);
    return ease((now - start) / TIMING.draw);
  }

  /** まだ動いている表示があるか（なければ、描き直さなくてよい） */
  busy(now: number) {
    const c = this.current;
    const settling =
      !!c && !this.instant && now - c.born < TIMING.reveal + TIMING.nodeFade + TIMING.draw;
    return settling || this.ghosts.length > 0;
  }
}

/** 前の経路の濃さ（1 → 0） */
export const ghostAlpha = (g: Track, now: number) => {
  if (g.ended === null) return 1;
  const age = now - g.ended - TIMING.ghostHold;
  return age <= 0 ? 1 : 1 - ease(age / TIMING.ghostFade);
};

/** 判断の一文。計画が変わったときだけ求める */
export const statusOf = (plan: VizPlan | null, intent: string) => {
  if (!plan) {
    // 計画のないとき：落ちる・退くなどの判断があれば、それを言う
    return intent && intent !== "落ち着いている" && !intent.startsWith("最短経路")
      ? intent
      : "目標帯で待っている";
  }
  if (plan.cost !== null) {
    if (!plan.steps) return "同じ足場の上を、目指す点まで歩く";
    // 数と単位の間は改行しない空白、「・」の後は WORD JOINER（2 行に折るときは「、」の後で折る）
    const n = (v: number | string, unit: string) => `${v}\u00a0${unit}`;
    const route = `${n(plan.steps, "手")}・\u2060${n(plan.cost.toFixed(1), "秒")}`;
    return plan.explored.length
      ? `足場\u00a0${n(plan.explored.length, "本")}を調べ、${route}の経路を選んだ`
      : `最短経路：${route}`;
  }
  return plan.how;
};

/** 時定数 tau（ms）で target へ近づく。離れすぎていたら（画面の大きさの変化など）すぐ合わせる */
export const follow = (cur: number, target: number, dt: number, jump: number) => {
  if (!Number.isFinite(cur) || Math.abs(target - cur) > jump) return target;
  return target + (cur - target) * Math.exp(-dt / TIMING.follow);
};

type Pt = [number, number];

/** 折れ線の長さ */
export const lengthOf = (pts: Pt[]) => {
  let len = 0;
  for (let i = 1; i < pts.length; i++)
    len += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  return len;
};

/** 折れ線を、はじめから len の長さまでで切る */
export const trim = (pts: Pt[], len: number): Pt[] => {
  if (pts.length < 2) return pts.slice();
  const out: Pt[] = [pts[0]!];
  let left = len;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1]!;
    const [bx, by] = pts[i]!;
    const d = Math.hypot(bx - ax, by - ay);
    if (d >= left) {
      const k = d ? clamp01(left / d) : 0;
      out.push([ax + (bx - ax) * k, ay + (by - ay) * k]);
      return out;
    }
    out.push([bx, by]);
    left -= d;
  }
  return out;
};
