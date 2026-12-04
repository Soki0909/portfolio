/**
 * 装飾のモジュール（ロゴと同じ部品の比：線 1 : 外径 3）と、作品ごとのカバーの構成。
 * カバーは画像の代わりではなく、作品ごとに決まった図形の組み合わせ（実画像を用意したら置き換えられる）。
 */

const T = 1 / 3;

/** 1 マス（0〜1）に収まる部品。回転は 90° 単位 */
export const SHAPES = {
  arc: `M0 0A1 1 0 0 1 1 1H${1 - T}A${1 - T} ${1 - T} 0 0 0 0 ${T}z`,
  disc: "M0 0A1 1 0 0 1 1 1H0z",
  corner: `M0 0H1V1H${1 - T}V${T}H0z`,
  bar: `M0 0H1V${T}H0z`,
  square: "M0 0H1V1H0z",
} as const;

export type ShapeKind = keyof typeof SHAPES;

export interface Cell {
  x: number;
  y: number;
  kind: ShapeKind;
  /** 0〜3（× 90°） */
  rot: number;
}

/** 文字列から決まった数をつくる（FNV-1a） */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const WEIGHTS: [ShapeKind, number][] = [
  ["arc", 0.42],
  ["disc", 0.16],
  ["corner", 0.16],
  ["bar", 0.16],
  ["square", 0.1],
];

/**
 * 作品ごとの構成。空きマスを残し、塗りの多い部品（円・正方形）が重なりすぎないようにする。
 * 同じ種からは常に同じ構成になる。
 */
export function composition(key: string, cols = 3, rows = 2): Cell[] {
  for (let attempt = 0; attempt < 20; attempt++) {
    const rand = seeded(hash(`${key}#${attempt}`));
    const cells: Cell[] = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (rand() < 0.2) continue;
        let k = rand();
        let kind: ShapeKind = "arc";
        for (const [name, w] of WEIGHTS) {
          if (k < w) {
            kind = name;
            break;
          }
          k -= w;
        }
        cells.push({ x, y, kind, rot: Math.floor(rand() * 4) });
      }
    }
    const heavy = cells.filter((c) => c.kind === "disc" || c.kind === "square").length;
    const filled = cells.length;
    if (
      filled >= Math.ceil(cols * rows * 0.6) &&
      filled < cols * rows &&
      heavy <= Math.ceil((cols * rows) / 3)
    )
      return cells;
  }
  return [{ x: 0, y: 0, kind: "arc", rot: 0 }];
}
