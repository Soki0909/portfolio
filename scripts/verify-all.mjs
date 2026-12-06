// 変更後の確認を、互いに依存しないものは並列にまとめて走らせる。
//   1. 整形・型検査・単体テスト（並列）
//   2. ビルド
//   3. 公開物の検査
//   4. E2E（ワーカーは Playwright の既定。手元では既定の 8 が最速だった）
// 失敗したものは出力をそのまま見せ、そこで止める。
//   node scripts/verify-all.mjs [--no-e2e] [-- <playwright の引数>]
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const sep = args.indexOf("--");
const e2eArgs = sep >= 0 ? args.slice(sep + 1) : [];
const noE2e = args.includes("--no-e2e");

/** pnpm のスクリプトを走らせ、出力をためておく */
const run = (script, extra = []) =>
  new Promise((resolve) => {
    const t0 = performance.now();
    // Windows でも pnpm（.cmd）を起動できるよう、シェルに 1 行のコマンドとして渡す
    const cmd = [
      "pnpm",
      "-s",
      script,
      ...extra.map((x) => (/[\s"]/.test(x) ? JSON.stringify(x) : x)),
    ];
    const p = spawn(cmd.join(" "), { shell: true, env: process.env });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) =>
      resolve({ script, code, out, sec: ((performance.now() - t0) / 1000).toFixed(1) }),
    );
  });

const report = (results) => {
  for (const r of results) console.log(`${r.code === 0 ? "✓" : "✘"} ${r.script}（${r.sec} 秒）`);
  const bad = results.filter((r) => r.code !== 0);
  for (const r of bad) console.log(`\n--- ${r.script} の出力 ---\n${r.out}`);
  if (bad.length) process.exit(1);
};

const t0 = performance.now();
report(await Promise.all([run("format:check"), run("check"), run("test")]));
report([await run("build")]);
report([await run("verify:dist")]);
if (!noE2e) report([await run("test:e2e", e2eArgs)]);
console.log(`すべて通過（${((performance.now() - t0) / 1000).toFixed(1)} 秒）`);
