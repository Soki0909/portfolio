/**
 * ビルド後に、リンクを共有したときの画像（OGP、1200×630 の PNG）を dist/og/ に作る（#186）。
 * - サイト共通（og/site.png）：白地にロゴ「kume」と、「e」の上で旗を持って手を振る相棒（Buddy と同じ形）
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
 * 相棒（src/components/Buddy.astro と同じ形）。左手を挙げて手を振り、右手に旗を持つ（#278）。
 * 目は笑った形（Buddy の happy）。腕は Buddy の腕を、体の左のつけ根で 60 度回した位置に描く。
 * 描く範囲は腕と旗を含む x -7〜32、y -11〜28。体（x 4〜20、y 8〜28）の高さを bodyHeight にし、
 * 足もとが画像の下端に来るように切り出す。bodyLeft は画像の左端から体の左端までの距離
 */
const VB = { x: -7, y: -11, w: 39, h: 39 };
async function buddyPng(bodyHeight: number) {
  const unit = bodyHeight / 20;
  const width = Math.round(VB.w * unit);
  const height = Math.round(VB.h * unit);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" width="${width}" height="${height}">
<g fill="${INK}">
<rect x="20" y="15" width="2.6" height="2"/><rect x="22" y="-10" width="1.8" height="27"/><path d="M23.8 -10H31l-2.6 3.4L31 -3.2h-7.2z"/>
<rect x="-3" y="13.4" width="7" height="2.6" transform="rotate(60 4 14.7)"/>
<path d="M4 24V12a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v12z"/><rect x="6" y="24" width="3.2" height="4"/><rect x="14.8" y="24" width="3.2" height="4"/>
</g>
<path d="M8 16.4l1.5-2.4 1.5 2.4M13 16.4l1.5-2.4 1.5 2.4" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="square"/>
<path d="M-1.6 3.4l-1.4-1.8M-3.6 6.2l-2.2-0.8" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linecap="square"/>
</svg>`;
  const png = await sharp(Buffer.from(svg), { density: 72 * Math.max(1, unit) })
    .resize({ width, height })
    .png()
    .toBuffer();
  return {
    png,
    width,
    height,
    bodyLeft: Math.round((4 - VB.x) * unit),
    bodyWidth: Math.round(16 * unit),
  };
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
  const buddy = await buddyPng(120);
  const eTop = await topOfLastLetter(logo);
  // ロゴと相棒を合わせたまとまりを、上下の中央に置く
  const rise = Math.max(0, buddy.height - eTop);
  const lx = Math.round((W - lw) / 2);
  const ly = Math.round((H - lh - rise) / 2) + rise;
  return sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
    .composite([
      { input: logo, left: lx, top: ly },
      // 「e」の上、右寄りに立つ
      {
        input: buddy.png,
        left: lx + lw - buddy.bodyWidth - 24 - buddy.bodyLeft,
        top: ly + eTop - buddy.height,
      },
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
  // 挙げた手と旗まで帯の中に収める（画像に重ねない）
  const buddy = await buddyPng(34);
  const rule = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="2"><rect width="${W}" height="2" fill="${INK}"/></svg>`,
  );
  return sharp({ create: { width: W, height: H, channels: 3, background: "#ffffff" } })
    .composite([
      { input: img, left: 0, top: 0 },
      { input: rule, left: 0, top: area },
      { input: logo, left: 40, top: area + Math.round((band - lh) / 2) },
      // 相棒はロゴの右に立つ。足もとは帯の下端の少し上
      { input: buddy.png, left: 40 + lw + 18, top: area + band - 6 - buddy.height },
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
