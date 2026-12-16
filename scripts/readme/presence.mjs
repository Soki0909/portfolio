/**
 * キャラクターが図の中に見えている時間を測る（確かめ用）。
 * node scripts/readme/presence.mjs [版の幅...]
 * 図ごとに、1 周の長さ、見えている割合、いちばん長く見えない時間を出す。
 */
import { FIGURES } from "./figures.mjs";
import { HEADS, heading, title } from "./heads.mjs";
import { TIERS } from "./lib.mjs";

const widths = process.argv.slice(2).map(Number);
const tiers = TIERS.filter((t) => !widths.length || widths.includes(t.w));
globalThis.__readmeActors = [];

function measure(name, out) {
  const H = out.h;
  for (const { actor: a, T } of globalThis.__readmeActors) {
    const mv = [...a.moves].sort((p, q) => p[0] - q[0]);
    const hidden = (t) => {
      // 面の内側に隠れている（emerge の前・submerge の後）
      let v = a.hop0;
      for (const h of a.hopAnims) if (t >= h.t0) v = t >= h.t0 + h.dur ? h.kfs.at(-1).v[0] : 0;
      return v > 10;
    };
    let i = 0;
    let vis = 0;
    let gap = 0;
    let maxGap = 0;
    const dt = 0.05;
    for (let t = 0; t < T; t += dt) {
      while (i < mv.length - 1 && mv[i + 1][0] <= t) i++;
      const [, x, y] = mv[i];
      const px = a.nx(x);
      const on =
        y > 4 && y - a.W * 0.5 < H && px > -a.W * 0.3 && px < out.w + a.W * 0.3 && !hidden(t);
      if (on) {
        vis += dt;
        gap = 0;
      } else {
        gap += dt;
        maxGap = Math.max(maxGap, gap);
      }
    }
    console.log(
      `${name.padEnd(22)} T=${T.toFixed(1).padStart(5)}s  見えている ${((vis / T) * 100).toFixed(0).padStart(3)}%  いない最長 ${maxGap.toFixed(1)}s`,
    );
  }
  globalThis.__readmeActors = [];
}

for (const t of tiers) {
  measure(`title-${t.w}`, title(t, "light"));
  for (const f of FIGURES) {
    if (!["pages", "mechanism", "quality", "footer"].includes(f.key)) continue;
    measure(`${f.key}-${t.w}`, f.draw(t, "light"));
  }
}
for (const h of HEADS) measure(`head-${h.key}`, heading(h, "light"));
