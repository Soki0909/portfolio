/**
 * 収録の入口：`pnpm record`。public/take/ にコマの画像と take.json（カーソル・印・URL）を書く。
 */
import { fileURLToPath } from "node:url";
import { Capture } from "./capture.ts";
import { Director } from "./director.ts";
import { scenario, SITE } from "../scenario.ts";

const outDir = fileURLToPath(new URL("../public/take/", import.meta.url));
const VIEW = { width: 1280, height: 720 };

const cap = new Capture({ ...VIEW, scale: 2, outDir, quality: 94, seed: 9 });
const started = Date.now();
await cap.launch();
const d = new Director(cap, { x: VIEW.width + 40, y: VIEW.height * 0.8 });
await scenario(d);
await cap.finish({
  site: SITE,
  viewport: VIEW,
  scale: 2,
  recordedAt: new Date().toISOString(),
  states: d.states,
  marks: d.marks,
});
console.log(
  `${cap.count} コマ（${(cap.count / 60).toFixed(2)} 秒）を ${((Date.now() - started) / 1000).toFixed(1)} 秒で収録`,
);
