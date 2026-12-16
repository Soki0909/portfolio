/**
 * 図版の動きを、コマ送りで 1 枚の一覧画像にする（動きを細かく確かめるため）。
 *   node scripts/readme/frames.mjs docs/readme/head-ideas-light.svg --from 1 --to 6 --step 0.1 --out a.png
 *
 * SVG をページに直接埋め込み、すべての CSS アニメーションを止めて、指定した時刻へ送ってから撮る。
 * --width は本文欄に合わせて伸びる図（width="100%"）を描く幅。--scale は拡大率（既定 2）。
 * --clip "x,y,w,h" で図の一部だけを撮る。--cols は 1 行に並べるコマの数。
 */
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const file = process.argv[2];
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? def : process.argv[i + 1];
};
const from = Number(arg("from", "0"));
const to = Number(arg("to", "5"));
const step = Number(arg("step", "0.1"));
const cols = Number(arg("cols", "8"));
const scale = Number(arg("scale", "2"));
const width = arg("width", null);
const out = arg("out", "frames.png");
const clip = arg("clip", null)?.split(",").map(Number);
const dark = /-dark\./.test(file);

const svg = readFileSync(file, "utf8");
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1400, height: 900 },
  deviceScaleFactor: scale,
});
await page.setContent(
  `<body style="margin:0;background:${dark ? "#0d1117" : "#ffffff"}"><div id="w" style="display:inline-block;${width ? `width:${width}px;` : ""}padding:0">${svg.replace(/^<svg /, '<svg style="display:block" ')}</div></body>`,
);
await page.waitForTimeout(200);
const box = await page.locator("#w > svg").boundingBox();
const region = clip
  ? { x: box.x + clip[0], y: box.y + clip[1], width: clip[2], height: clip[3] }
  : { x: box.x, y: box.y, width: box.width, height: box.height };
const shots = [];
const times = [];
for (let t = from; t <= to + 1e-9; t += step) times.push(Math.round(t * 1000) / 1000);
for (const t of times) {
  await page.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = ms;
    }
  }, t * 1000);
  shots.push(await page.screenshot({ clip: region }));
}
await browser.close();

// 一覧にする（コマの下に時刻）
const fw = Math.round(region.width * scale);
const fh = Math.round(region.height * scale);
const label = 22;
const gap = 6;
const rows = Math.ceil(shots.length / cols);
const W = cols * (fw + gap) + gap;
const H = rows * (fh + label + gap) + gap;
const comps = [];
shots.forEach((buf, i) => {
  const x = gap + (i % cols) * (fw + gap);
  const y = gap + Math.floor(i / cols) * (fh + label + gap);
  comps.push({ input: buf, left: x, top: y });
  const txt = `<svg xmlns="http://www.w3.org/2000/svg" width="${fw}" height="${label}"><text x="2" y="16" font-family="monospace" font-size="15" fill="#c00">${times[i].toFixed(3)}s</text></svg>`;
  comps.push({ input: Buffer.from(txt), left: x, top: y + fh });
});
await sharp({ create: { width: W, height: H, channels: 3, background: "#888888" } })
  .composite(comps)
  .png()
  .toFile(out);
console.log(`${shots.length} コマ → ${out}`);
