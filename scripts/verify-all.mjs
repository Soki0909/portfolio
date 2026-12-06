// 変更後の確認を、互いに依存しないものは並列にまとめて走らせる。
//   1. 整形・型検査・単体テスト（並列）
//   2. ビルド
//   3. 公開物の検査
//   4. E2E（ワーカーは Playwright の既定。手元では既定の 8 が最速だった）
// 失敗したものは出力をそのまま見せ、そこで止める。
//   node scripts/verify-all.mjs [--no-e2e] [-- <playwright の引数>]
// 引数の扱いは scripts/verify-args.mjs。
import { spawn } from "node:child_process";
import { USAGE, parseVerifyArgs, playwrightCommand } from "./verify-args.mjs";

const { noE2e, e2eArgs, unknown } = parseVerifyArgs(process.argv.slice(2));
if (unknown.length > 0) {
  console.error(`知らないオプション：${unknown.join(" ")}\n${USAGE}`);
  process.exit(2);
}

/**
 * コマンドを走らせ、出力をためておく。
 * pnpm のスクリプト（引数なし）は、Windows でも pnpm（.cmd）を起動できるようシェルを通す。
 * 引数を渡す E2E は、シェルを通さず Playwright を直接起動する（verify-args.mjs）。
 */
const run = (label, command = { file: `pnpm -s ${label}`, args: [], shell: true }) =>
  new Promise((resolve) => {
    const t0 = performance.now();
    const p = spawn(command.file, command.args, {
      shell: command.shell ?? false,
      env: process.env,
    });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("error", (e) => (out += String(e)));
    p.on("close", (code) =>
      resolve({ script: label, code, out, sec: ((performance.now() - t0) / 1000).toFixed(1) }),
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
if (!noE2e) {
  if (e2eArgs.length > 0) console.log(`Playwright に渡す引数：${JSON.stringify(e2eArgs)}`);
  report([await run("test:e2e", playwrightCommand(e2eArgs))]);
}
console.log(`すべて通過（${((performance.now() - t0) / 1000).toFixed(1)} 秒）`);
