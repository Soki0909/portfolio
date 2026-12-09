/**
 * ロゴ「kume」の字形（正方形グリッドの部品）。Logo.astro と、共有用の画像（integrations/og-images.ts）で使う。
 */
export const LOGO_VIEWBOX = "-0.3 -4.3 49.1 14.6";

export const LOGO_LETTERS: { char: string; x: number; parts: { kind: string; d: string }[] }[] = [
  {
    char: "k",
    x: 0.0,
    parts: [
      { kind: "stem", d: "M0 -4h2.6v14h-2.6z" },
      { kind: "arm", d: "M1.3 8.337L8.845 0L5.339 0L1.3 4.463z" },
      { kind: "leg", d: "M2.666 4.89L5.679 10L8.817 10L4.567 2.79z" },
    ],
  },
  {
    char: "u",
    x: 9.9,
    parts: [
      { kind: "stem", d: "M0 0h2.6v7.4h-2.6z" },
      { kind: "corner", d: "M2.6 7.4L0 7.4A2.6 2.6 0 0 0 2.6 10z" },
      { kind: "bar", d: "M2.6 7.4h4.8v2.6h-4.8z" },
      { kind: "stem", d: "M7.4 0h2.6v10h-2.6z" },
    ],
  },
  {
    char: "m",
    x: 21.2,
    parts: [
      { kind: "stem", d: "M0 0h2.6v10h-2.6z" },
      { kind: "bar", d: "M2.6 0h4.1v2.6h-4.1z" },
      { kind: "corner", d: "M6.7 2.6L9.3 2.6A2.6 2.6 0 0 0 6.7 0z" },
      { kind: "stem", d: "M6.7 2.6h2.6v7.4h-2.6z" },
      { kind: "bar", d: "M9.3 0h4.1v2.6h-4.1z" },
      { kind: "corner", d: "M13.4 2.6L16 2.6A2.6 2.6 0 0 0 13.4 0z" },
      { kind: "stem", d: "M13.4 2.6h2.6v7.4h-2.6z" },
    ],
  },
  {
    char: "e",
    x: 38.5,
    parts: [
      { kind: "corner", d: "M2.6 2.6L2.6 0A2.6 2.6 0 0 0 0 2.6z" },
      { kind: "bar", d: "M2.6 0h4.8v2.6h-4.8z" },
      { kind: "corner", d: "M7.4 2.6L10 2.6A2.6 2.6 0 0 0 7.4 0z" },
      { kind: "stem", d: "M7.4 2.6h2.6v3.605h-2.6z" },
      { kind: "bar", d: "M2.6 3.995h4.8v2.21h-4.8z" },
      { kind: "stem", d: "M0 2.6h2.6v4.8h-2.6z" },
      { kind: "corner", d: "M2.6 7.4L0 7.4A2.6 2.6 0 0 0 2.6 10z" },
      { kind: "bar", d: "M2.6 7.4h7.01v2.6h-7.01z" },
    ],
  },
];

/** 部品をまとめた 1 枚の SVG（塗りの色を指定）。継ぎ目に線が出ないよう同じ色の細い線で重ねる */
export function logoSvg(color: string): string {
  const body = LOGO_LETTERS.map(
    (l) =>
      `<g transform="translate(${l.x} 0)">${l.parts.map((p) => `<path d="${p.d}"/>`).join("")}</g>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${LOGO_VIEWBOX}" fill="${color}" stroke="${color}" stroke-width="0.1" stroke-linejoin="miter">${body}</svg>`;
}
