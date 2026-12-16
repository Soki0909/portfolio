/**
 * レビュー用のコマの一覧：`pnpm frames [動画] [間隔のコマ数]`。
 * 動画から一定間隔でコマを抜き、5×5 に並べた画像を out/sheets/ に書く（時系列の確認に使う）。
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";

const [src = "out/9me-demo.mp4", step = "12"] = process.argv.slice(2);
rmSync("out/sheets", { recursive: true, force: true });
mkdirSync("out/sheets", { recursive: true });
execFileSync(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-i",
    src,
    "-vf",
    `select='not(mod(n\\,${step}))',scale=480:-1,tile=5x5`,
    "-fps_mode",
    "passthrough",
    "out/sheets/%02d.png",
  ],
  { stdio: "inherit" },
);
console.log(`out/sheets/ に書いた（${step} コマごと、1 枚 25 コマ）`);
