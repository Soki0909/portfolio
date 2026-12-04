/**
 * 小文字「kume」のロゴと、サイト全体の装飾に共通する構成要素（モジュール）。
 *
 * グリッド単位 1 = 線の太さ。x ハイト 6、四分円環は外径 3・内径 2。
 * 部品は 3 種類だけ：棒（矩形）・弧（四分円環）・角（L 字）。
 * 入口ではこの部品が組み上がり、本編では同じ部品が見出しやカバーの装飾になる。
 */

export type Quadrant = "tl" | "tr" | "bl" | "br";

export type Piece =
  | { kind: "bar"; x: number; y: number; w: number; h: number }
  | { kind: "arc" | "corner"; cx: number; cy: number; ro: number; ri: number; q: Quadrant };

/** x ハイトの半分（＝四分円環の外径） */
export const R = 3;
const RI = R - 1;
/** 文字間 */
const SP = 1.5;
/** k のアセンダー */
const ASC = 3;

const sign: Record<Quadrant, [number, number]> = {
  tl: [-1, -1],
  tr: [1, -1],
  bl: [-1, 1],
  br: [1, 1],
};

const bar = (x: number, y: number, w: number, h: number): Piece => ({ kind: "bar", x, y, w, h });
const arc = (cx: number, cy: number, q: Quadrant): Piece => ({
  kind: "arc",
  cx,
  cy,
  ro: R,
  ri: RI,
  q,
});
const corner = (cx: number, cy: number, q: Quadrant): Piece => ({
  kind: "corner",
  cx,
  cy,
  ro: R,
  ri: RI,
  q,
});

function move(p: Piece, dx: number): Piece {
  return p.kind === "bar" ? { ...p, x: p.x + dx } : { ...p, cx: p.cx + dx };
}

export interface Letter {
  char: string;
  pieces: Piece[];
}

/** 文字ごとの部品（原点は各文字の左上、x ハイトの上端が y=0） */
function letters(): Letter[] {
  const H = 2 * R;
  const out: Letter[] = [];
  let x = 0;
  const push = (char: string, pieces: Piece[], width: number) => {
    out.push({ char, pieces: pieces.map((p) => move(p, x)) });
    x += width + SP;
  };
  push("k", [bar(0, -ASC, 1, H + ASC), arc(1, 0, "br"), arc(1, H, "tr")], 1 + R);
  push("u", [bar(0, 0, 1, R), bar(2 * R - 1, 0, 1, R), arc(R, R, "bl"), arc(R, R, "br")], 2 * R);
  push(
    "m",
    [
      corner(R, R, "tl"),
      arc(R, R, "tr"),
      arc(3 * R - 1, R, "tl"),
      arc(3 * R - 1, R, "tr"),
      bar(0, R, 1, R),
      bar(2 * R - 1, R, 1, R),
      bar(4 * R - 2, R, 1, R),
    ],
    4 * R - 1,
  );
  push(
    "e",
    [
      corner(R, R, "tl"),
      arc(R, R, "tr"),
      arc(R, R, "bl"),
      bar(0, R, 2 * R, 1),
      bar(R, 2 * R - 1, R * 0.75, 1),
    ],
    2 * R,
  );
  return out;
}

export const KUME = letters();
/** ロゴ全体の外形（viewBox 用） */
export const KUME_BOX = {
  x: 0,
  y: -ASC,
  w: 1 + R + SP + 2 * R + SP + (4 * R - 1) + SP + 2 * R,
  h: 2 * R + ASC,
};

const n = (v: number) => Math.round(v * 1000) / 1000;

/** 部品の SVG パス。gap は部品どうしの継ぎ目に空ける隙間（グリッド単位） */
export function pathOf(p: Piece, gap = 0): string {
  const g = gap / 2;
  if (p.kind === "bar") {
    return `M${n(p.x + g)} ${n(p.y + g)}h${n(p.w - gap)}v${n(p.h - gap)}h${n(-(p.w - gap))}z`;
  }
  const [sx, sy] = sign[p.q];
  const { cx, cy } = p;
  if (p.kind === "corner") {
    // L 字：外側の正方形から内側の正方形を抜いた形。継ぎ目（軸上の 2 辺）だけ隙間を空ける
    const ox = cx + sx * p.ro;
    const oy = cy + sy * p.ro;
    const ix = cx + sx * p.ri;
    const iy = cy + sy * p.ri;
    const ax = cx + sx * g;
    const ay = cy + sy * g;
    return `M${n(ax)} ${n(oy)}H${n(ox)}V${n(ay)}H${n(ix)}V${n(iy)}H${n(ax)}z`;
  }
  const ro = p.ro;
  const ri = p.ri;
  // 縦軸上（外）→ 横軸上（外）→ 横軸上（内）→ 縦軸上（内）
  const a = [cx + sx * g, cy + sy * ro];
  const b = [cx + sx * ro, cy + sy * g];
  const c = [cx + sx * ri, cy + sy * g];
  const d = [cx + sx * g, cy + sy * ri];
  const sweep = p.q === "tr" || p.q === "bl" ? 1 : 0;
  return (
    `M${n(a[0]!)} ${n(a[1]!)}A${ro} ${ro} 0 0 ${sweep} ${n(b[0]!)} ${n(b[1]!)}` +
    `L${n(c[0]!)} ${n(c[1]!)}A${ri} ${ri} 0 0 ${1 - sweep} ${n(d[0]!)} ${n(d[1]!)}z`
  );
}

/** 部品の外接矩形 */
export function boxOf(p: Piece): { x: number; y: number; w: number; h: number } {
  if (p.kind === "bar") return { x: p.x, y: p.y, w: p.w, h: p.h };
  const [sx, sy] = sign[p.q];
  return {
    x: sx < 0 ? p.cx - p.ro : p.cx,
    y: sy < 0 ? p.cy - p.ro : p.cy,
    w: p.ro,
    h: p.ro,
  };
}

/** 1 マスに収まる装飾用のモジュール（見出しの記号など）。viewBox 0 0 1 1 */
export function cellPath(
  kind: "arc" | "corner" | "bar" | "dot",
  q: Quadrant = "br",
  t = 1 / 3,
): string {
  if (kind === "bar") return `M0 ${n(1 - t)}h1v${n(t)}h-1z`;
  if (kind === "dot") return `M0 0h1v1h-1z`;
  // 1 マスを四分円環 1 つの外接矩形とみなす
  const unit = 1 / R;
  const centre: Record<Quadrant, [number, number]> = {
    tl: [1, 1],
    tr: [0, 1],
    bl: [1, 0],
    br: [0, 0],
  };
  const [cx, cy] = centre[q];
  const piece: Piece = { kind, cx, cy, ro: 1, ri: 1 - t, q };
  void unit;
  return pathOf(piece);
}
