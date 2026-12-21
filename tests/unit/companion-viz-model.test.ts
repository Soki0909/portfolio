import { describe, expect, test } from "vitest";
import type { VizPlan } from "../../src/scripts/companion";
import {
  PlanTracks,
  TIMING,
  follow,
  ghostAlpha,
  lengthOf,
  statusOf,
  trim,
} from "../../src/scripts/companion-viz-model";

const plan = (gx: number, gy: number, extra: Partial<VizPlan> = {}): VizPlan => ({
  how: "最短経路に沿って移動",
  segs: [
    {
      kind: "walk",
      pts: [
        [0, gy],
        [gx, gy],
      ],
    },
  ],
  goal: { x: gx, y: gy },
  cost: 1.2,
  steps: 2,
  explored: [
    { x1: 0, x2: 10, y: gy, cost: 0 },
    { x1: 0, x2: 10, y: gy + 20, cost: 0.6 },
    { x1: 0, x2: 10, y: gy + 40, cost: 1.2 },
  ],
  tree: [],
  waypoints: [],
  at: 0,
  ...extra,
});

describe("経路探索の表示：経路の記録", () => {
  test("同じ行き先へ一歩進んだだけなら、灯し直さず、前の経路にもしない", () => {
    const t = new PlanTracks();
    t.update(plan(100, 50), 0);
    t.update(plan(102, 50), 500);
    expect(t.current?.born).toBe(0);
    expect(t.ghosts).toHaveLength(0);
  });

  test("一歩ごとに探し直しても、行き先を決めたときの経路全体を覚え、移動を終えたら前の経路として残す", () => {
    const t = new PlanTracks();
    const first = plan(100, 50);
    t.update(first, 0);
    t.update(plan(101, 50), 300);
    t.update(plan(100, 50), 600);
    expect(t.current?.route).toBe(first.segs);
    t.update(null, 900);
    expect(t.ghosts[0]?.route).toBe(first.segs);
  });

  test("行き先が変わったら、それまでの経路を前の経路として残し、2 本までにする", () => {
    const t = new PlanTracks();
    t.update(plan(100, 50), 0);
    t.update(plan(300, 50), 100);
    t.update(plan(500, 50), 200);
    t.update(plan(700, 50), 300);
    expect(t.current?.born).toBe(300);
    expect(t.ghosts).toHaveLength(TIMING.maxGhosts);
    expect(t.ghosts[0]?.plan.goal?.x).toBe(500);
  });

  test("落ち着くと経路は前の経路になり、しばらく残ってから消える", () => {
    const t = new PlanTracks();
    t.update(plan(100, 50), 0);
    t.update(null, 1000);
    expect(t.current).toBeNull();
    const g = t.ghosts[0]!;
    expect(ghostAlpha(g, 1000 + TIMING.ghostHold)).toBe(1);
    expect(ghostAlpha(g, 1000 + TIMING.ghostHold + TIMING.ghostFade / 2)).toBeGreaterThan(0);
    expect(ghostAlpha(g, 1000 + TIMING.ghostHold + TIMING.ghostFade)).toBe(0);
    t.prune(1000 + TIMING.ghostHold + TIMING.ghostFade);
    expect(t.ghosts).toHaveLength(0);
    expect(t.busy(1000 + TIMING.ghostHold + TIMING.ghostFade + 1)).toBe(false);
  });

  test("確定した足場は、到着時間の短い順に灯る", () => {
    const t = new PlanTracks();
    t.update(plan(100, 50), 0);
    const c = t.current!;
    const at = TIMING.reveal / 2;
    const near = t.nodeAlpha(c, 0, at);
    const mid = t.nodeAlpha(c, 0.6, at);
    const far = t.nodeAlpha(c, 1.2, at);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThanOrEqual(far);
    expect(far).toBe(0);
    expect(t.nodeAlpha(c, 1.2, TIMING.reveal + TIMING.nodeFade)).toBe(1);
    expect(t.drawn(c, 0)).toBe(0);
    expect(t.drawn(c, TIMING.reveal + TIMING.draw)).toBe(1);
  });

  test("動きを減らす設定では、すぐに描ききる", () => {
    const t = new PlanTracks(true);
    t.update(plan(100, 50), 0);
    expect(t.nodeAlpha(t.current!, 1.2, 0)).toBe(1);
    expect(t.drawn(t.current!, 0)).toBe(1);
    expect(t.busy(0)).toBe(false);
  });
});

describe("経路探索の表示：判断の一文", () => {
  test("探索した経路は、調べた足場の数・手数・時間を言う", () => {
    expect(statusOf(plan(100, 50), "")).toBe(
      "足場\u00a03\u00a0本を調べ、2\u00a0手・\u20601.2\u00a0秒の経路を選んだ",
    );
  });
  test("直接跳ぶときは、探索したように言わない", () => {
    const p = plan(100, 50, {
      cost: null,
      steps: null,
      explored: [],
      how: "読み進めている：先回りして跳び降りる",
    });
    expect(statusOf(p, "")).toBe("読み進めている：先回りして跳び降りる");
  });
  test("計画がないときは、待っているか、そのときの判断を言う", () => {
    expect(statusOf(null, "落ち着いている")).toBe("目標帯で待っている");
    expect(statusOf(null, "足場がない：落ちる")).toBe("足場がない：落ちる");
  });
});

describe("経路探索の表示：補助", () => {
  test("follow は近づき、離れすぎていればすぐ合わせる", () => {
    const v = follow(0, 100, TIMING.follow, 500);
    expect(v).toBeGreaterThan(60);
    expect(v).toBeLessThan(100);
    expect(follow(0, 1000, 16, 500)).toBe(1000);
    expect(follow(NaN, 5, 16, 500)).toBe(5);
  });
  test("trim は折れ線を長さで切る", () => {
    const pts: [number, number][] = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    expect(lengthOf(pts)).toBe(20);
    expect(trim(pts, 15)).toEqual([
      [0, 0],
      [10, 0],
      [10, 5],
    ]);
    expect(trim(pts, 100)).toEqual(pts);
  });
});
