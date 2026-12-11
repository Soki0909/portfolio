/**
 * ビルド後に、リンクを共有したときの画像（OGP、1200×630 の PNG）を dist/og/ に作る（#186）。
 * - サイト共通（og/site.png）：白地にロゴ「kume」と、「e」の上に立つ相棒（Buddy と同じ形・眼鏡をかけた姿）
 * - 画像のある作品・活動（og/works/<id>.png など）：1 枚目の画像を切り取らずに収め、下の帯にロゴと相棒を置く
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

/**
 * 相棒（src/components/Buddy.astro と同じ形）。体・足・目と、持ち物の眼鏡だけを描く。
 * 体の範囲（x 4〜20、y 8〜28）を、足もとが画像の下端に来るように切り出す
 */
function buddyPng(height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 8 16 20" width="${(height * 16) / 20}" height="${height}">
<g fill="${INK}"><path d="M4 24V12a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v12z"/><rect x="6" y="24" width="3.2" height="4"/><rect x="14.8" y="24" width="3.2" height="4"/></g>
<g fill="#ffffff"><rect x="8.2" y="13" width="2.6" height="4.2"/><rect x="13.2" y="13" width="2.6" height="4.2"/></g>
<g fill="none" stroke="#ffffff" stroke-width="1.1"><circle cx="9.5" cy="15.1" r="3.1"/><circle cx="14.5" cy="15.1" r="3.1"/></g>
</svg>`;
  return sharp(Buffer.from(svg), { density: 72 * Math.max(1, height / 20) })
    .resize({ height })
    .png()
    .toBuffer();
}

/** ロゴの右端の文字（e）の上端。相棒をその上に立たせる */
async function topOfLastLetter(logo: Buffer) {
  const { data, info } = await sharp(logo)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const x0 = Math.round(info.width * 0.82);
  for (let y = 0; y < info.height; y++) {
    for (let x = x0; x < info.width; x++) {
      if (data[(y * info.width + x) * info.channels + 3]! > 128) return y;
    }
  }
  return 0;
}

async function sitePng() {
  const lw = 640;
  const logo = await logoPng(lw);
  const lh = (await sharp(logo).metadata()).height!;
  const bh = 120;
  const buddy = await buddyPng(bh);
  const bw = (await sharp(buddy).metadata()).width!;
  const eTop = await topOfLastLetter(logo);
  // ロゴと相棒を合わせたまとまりを、上下の中央に置く
  const rise = Math.max(0, bh - eTop);
  const lx = Math.round((W - lw) / 2);
  const ly = Math.round((H - lh - rise) / 2) + rise;
  return sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
    .composite([
      { input: logo, left: lx, top: ly },
      // 「e」の上、右寄りに立つ
      { input: buddy, left: lx + lw - bw - 24, top: ly + eTop - bh },
    ])
    .png()
    .toBuffer();
}

async function itemPng(file: string, credit?: string) {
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
  const bh = 46;
  const buddy = await buddyPng(bh);
  const rule = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="2"><rect width="${W}" height="2" fill="${INK}"/></svg>`,
  );
  return sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
    .composite([
      { input: img, left: 0, top: 0 },
      { input: rule, left: 0, top: area },
      { input: logo, left: 40, top: area + Math.round((band - lh) / 2) },
      // 相棒はロゴの右に、ロゴと足もとをそろえて立つ
      { input: buddy, left: 40 + lw + 18, top: area + Math.round((band - lh) / 2) + lh - bh },
      // 撮影者のクレジット（英字。帯の右端）
      ...(credit
        ? [
            {
              input: Buffer.from(
                `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${band}"><text x="${W - 40}" y="${band / 2}" text-anchor="end" dominant-baseline="central" font-family="sans-serif" font-size="22" fill="${INK}">${credit}</text></svg>`,
              ),
              left: 0,
              top: area,
            },
          ]
        : []),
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
        for (const { ref, file, credit } of items) {
          const src = fileURLToPath(new URL(`../src/assets/items/${file}`, import.meta.url));
          await write(`/og/${ref}.png`, itemPng(src, credit));
        }
        logger.info(`共有用の画像を ${items.length + 1} 枚出力`);
      },
    },
  };
}
