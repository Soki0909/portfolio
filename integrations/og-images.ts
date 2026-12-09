/**
 * ビルド後に、リンクを共有したときの画像（OGP、1200×630 の PNG）を dist/og/ に作る（#186）。
 * - サイト共通（og/site.png）：白地にロゴ「kume」、四隅に Home のアイコンと同じ角の印
 * - 画像のある作品・活動（og/works/<id>.png など）：1 枚目の画像を切り取らずに収め、下の帯にロゴを置く
 * 文字は使わない（ビルド環境のフォントに左右されないため）。ページ名はサービスがタイトルとして添える。
 */
import type { AstroIntegration } from "astro";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { logoSvg } from "../src/lib/logo";
import { OG_SITE, OG_SIZE, ogSources } from "../src/lib/og";

const { width: W, height: H } = OG_SIZE;
const INK = "#111111";

const logoPng = (w: number, color = INK) =>
  sharp(Buffer.from(logoSvg(color)), { density: 72 * Math.max(1, (w / 49.1) * 0.75) })
    .resize({ width: w })
    .png()
    .toBuffer();

/** 四隅の角の印（Home のアイコンの枠と同じ形） */
function ticks(inset: number, len: number, stroke: number) {
  const a = inset;
  const b = W - inset;
  const c = H - inset;
  const d = [
    `M${a} ${a + len}V${a}H${a + len}`,
    `M${b - len} ${a}H${b}V${a + len}`,
    `M${a} ${c - len}V${c}H${a + len}`,
    `M${b - len} ${c}H${b}V${c - len}`,
  ].join("");
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path d="${d}" fill="none" stroke="${INK}" stroke-width="${stroke}" stroke-linecap="square"/></svg>`,
  );
}

async function sitePng() {
  const lw = 640;
  const logo = await logoPng(lw);
  const lh = (await sharp(logo).metadata()).height!;
  return sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
    .composite([
      { input: ticks(72, 44, 4), left: 0, top: 0 },
      { input: logo, left: Math.round((W - lw) / 2), top: Math.round((H - lh) / 2) },
    ])
    .png()
    .toBuffer();
}

async function itemPng(file: string) {
  // 下の帯にロゴを置き、画像はその上の領域に切り取らずに収める（画像の中の文字を隠さない）
  const band = 76;
  const area = H - band;
  const img = await sharp(file)
    .resize({ width: W, height: area, fit: "contain", background: "#ffffff" })
    .flatten({ background: "#ffffff" })
    .toBuffer();
  const lw = 132;
  const logo = await logoPng(lw);
  const lh = (await sharp(logo).metadata()).height!;
  const rule = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="2"><rect width="${W}" height="2" fill="${INK}"/></svg>`,
  );
  return sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
    .composite([
      { input: img, left: 0, top: 0 },
      { input: rule, left: 0, top: area },
      { input: logo, left: 40, top: area + Math.round((band - lh) / 2) },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

export default function ogImages(): AstroIntegration {
  return {
    name: "portfolio:og-images",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const write = async (path: string, png: Promise<Buffer>) => {
          const out = fileURLToPath(new URL(path.slice(1), dir));
          mkdirSync(dirname(out), { recursive: true });
          await sharp(await png).toFile(out);
        };
        await write(OG_SITE, sitePng());
        const items = ogSources();
        for (const { ref, file } of items) {
          const src = fileURLToPath(new URL(`../src/assets/items/${file}`, import.meta.url));
          await write(`/og/${ref}.png`, itemPng(src));
        }
        logger.info(`共有用の画像を ${items.length + 1} 枚出力`);
      },
    },
  };
}
