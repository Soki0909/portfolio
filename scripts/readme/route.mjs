/**
 * キャラクターの経路探索（src/scripts/companion.ts の search と同じ規則）。README の図の足場に対して実際に解く。
 * ノード＝足場、重み＝かかる時間（秒）。辺は「歩く」「跳ぶ」「端から降りる」。
 */
import { G, clamp, physics } from "./lib.mjs";

/** surfaces: {x1, x2, y}[]、band: {y1, y2} */
export function search(S, start, x, band, W) {
  const D = physics(W);
  const walkCost = (d) => d / (d > W * 4 ? D.run : D.walk);
  const span = (dy) =>
    dy > W * 0.5
      ? clamp(W * 1.3 + Math.sqrt((2 * dy) / G) * D.run * 0.35, W * 1.6, W * 3.2)
      : W * 1.6;
  const n = S.length;
  const dist = Array(n).fill(Infinity);
  const entry = Array(n).fill(0);
  const prev = Array(n).fill(-1);
  const via = Array(n).fill(null);
  const fin = Array(n).fill(false);
  dist[start] = 0;
  entry[start] = x;
  let best = Infinity;
  let goal = -1;
  let goalX = 0;
  const relax = (j, c, ex, from, e) => {
    if (c < dist[j]) [dist[j], entry[j], prev[j], via[j]] = [c, ex, from, e];
  };
  // 目指す点：足場の右端（広い足場は左端も）
  const anchors = (s) => [
    s.x2 - D.body / 2,
    ...(s.x2 - s.x1 > D.body * 7 ? [s.x1 + D.body / 2] : []),
  ];
  for (;;) {
    let a = -1;
    for (let i = 0; i < n; i++)
      if (!fin[i] && dist[i] < Infinity && (a < 0 || dist[i] < dist[a])) a = i;
    if (a < 0 || dist[a] >= best) break;
    fin[a] = true;
    const A = S[a];
    const xa = entry[a];
    if (A.y >= band.y1 && A.y <= band.y2)
      for (const px of anchors(A)) {
        const c = dist[a] + walkCost(Math.abs(px - xa));
        if (c < best) [best, goal, goalX] = [c, a, px];
      }
    for (let b = 0; b < n; b++) {
      if (b === a || fin[b]) continue;
      const B = S[b];
      const dy = B.y - A.y;
      if (dy < -D.jumpUp || dy > D.jumpDown) continue;
      let fromX = clamp(clamp(xa, B.x1, B.x2), A.x1 + 2, A.x2 - 2);
      let toX = clamp(fromX, B.x1 + D.body / 2, B.x2 - D.body / 2);
      if (dy > 0 && toX >= A.x1 - 2 && toX <= A.x2 + 2) {
        const right = B.x2 - D.body / 2 > A.x2 + D.body;
        const left = B.x1 + D.body / 2 < A.x1 - D.body;
        if (!right && !left) continue;
        const goRight = right && (!left || Math.abs(A.x2 - xa) < Math.abs(xa - A.x1));
        fromX = goRight ? A.x2 - 2 : A.x1 + 2;
        toX = goRight
          ? Math.max(A.x2 + D.body, B.x1 + D.body / 2)
          : Math.min(A.x1 - D.body, B.x2 - D.body / 2);
      }
      const dx = Math.abs(toX - fromX);
      if (dx > span(dy)) continue;
      const rise = Math.max(0, -dy) + W * 0.45 + dx * 0.08;
      const T = Math.sqrt((2 * rise) / G) + Math.sqrt((2 * (rise + dy)) / G);
      relax(b, dist[a] + walkCost(Math.abs(fromX - xa)) + T + 0.12, toX, a, { fromX, x: toX });
    }
    for (const dir of [-1, 1]) {
      const edgeX = dir > 0 ? A.x2 : A.x1;
      const lx = edgeX + dir * 16;
      let hit = -1;
      S.forEach((C, c) => {
        if (C.y > A.y + 4 && lx >= C.x1 && lx <= C.x2 && (hit < 0 || C.y < S[hit].y)) hit = c;
      });
      if (hit < 0 || fin[hit]) continue;
      const T = Math.sqrt((2 * (S[hit].y - A.y)) / G);
      relax(hit, dist[a] + walkCost(Math.abs(edgeX - xa)) + T + 0.1, lx, a, {
        fromX: edgeX,
        x: lx,
      });
    }
  }
  if (goal < 0)
    throw new Error(
      `行き先に届く経路がない。足場の配置を見直す：${S.map((s, i) => `${s.word}${fin[i] ? "*" : ""} ${Math.round(s.x1)}-${Math.round(s.x2)}@${Math.round(s.y)}`).join(" ")}`,
    );
  const steps = [];
  for (let i = goal; i !== start; i = prev[i]) steps.unshift({ from: prev[i], to: i, ...via[i] });
  return {
    steps,
    goal,
    goalX,
    cost: best,
    explored: fin.flatMap((f, i) => (f ? [i] : [])),
    prev,
    entry,
    via,
  };
}
