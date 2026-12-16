/**
 * 収録の入口：`pnpm record [シナリオ.ts]`。public/take/ にコマの画像と take.json（カーソル・印・URL）を書く。
 */
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Capture } from "./capture.ts";
import { Director } from "./director.ts";

// 引数でシナリオのファイルを差し替えられる（試し撮り用）。既定は scenario.ts
const file = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2])).href
  : new URL("../scenario.ts", import.meta.url).href;
const { scenario, SITE } = (await import(file)) as typeof import("../scenario.ts");
const outDir = fileURLToPath(new URL("../public/take/", import.meta.url));
const VIEW = { width: 1280, height: 720 };
/** Math.random の種。キャラクターの台詞や跳び方が変わるので、選んだ値を固定する（試すときは DEMO_SEED） */
const SEED = Number(process.env["DEMO_SEED"] ?? 9);

const cap = new Capture({ ...VIEW, scale: 2, outDir, quality: 94, seed: SEED });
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
