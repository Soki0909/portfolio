/**
 * pnpm verify（scripts/verify-all.mjs）の引数の扱い。
 *   node scripts/verify-all.mjs [--no-e2e] [-- <playwright の引数>]
 * `--` より前だけを verify のオプションとして読み、後ろは 1 つずつそのまま Playwright へ渡す。
 */
import { createRequire } from "node:module";

export const USAGE = "使い方：pnpm verify [--no-e2e] [-- <Playwright の引数>]";
const OPTIONS = new Set(["--no-e2e"]);

/**
 * @param {string[]} argv process.argv.slice(2)
 * @returns {{ noE2e: boolean, e2eArgs: string[], unknown: string[] }}
 */
export function parseVerifyArgs(argv) {
  const sep = argv.indexOf("--");
  const own = sep >= 0 ? argv.slice(0, sep) : argv;
  return {
    noE2e: own.includes("--no-e2e"),
    e2eArgs: sep >= 0 ? argv.slice(sep + 1) : [],
    unknown: own.filter((a) => !OPTIONS.has(a)),
  };
}

/**
 * E2E（`pnpm test:e2e` = `playwright test`）を起動するコマンド。
 * シェルを通さず Node から Playwright の CLI を直接起動し、引数を再解釈させない
 * （日本語・空白・引用符を含む -g の絞り込みも、そのまま 1 つの引数として届く）。
 * @param {string[]} args
 */
export function playwrightCommand(args) {
  const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
  return { file: process.execPath, args: [cli, "test", ...args] };
}
