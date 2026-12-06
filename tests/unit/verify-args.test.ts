import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { parseVerifyArgs, playwrightCommand } from "../../scripts/verify-args.mjs";

describe("pnpm verify の引数", () => {
  test("引数なしは全工程", () => {
    expect(parseVerifyArgs([])).toEqual({ noE2e: false, e2eArgs: [], unknown: [] });
  });

  test("--no-e2e は -- より前だけで読む", () => {
    expect(parseVerifyArgs(["--no-e2e"]).noE2e).toBe(true);
    expect(parseVerifyArgs(["--", "--no-e2e"])).toEqual({
      noE2e: false,
      e2eArgs: ["--no-e2e"],
      unknown: [],
    });
    expect(parseVerifyArgs(["--no-e2e", "--", "-g", "--no-e2e"])).toEqual({
      noE2e: true,
      e2eArgs: ["-g", "--no-e2e"],
      unknown: [],
    });
  });

  test("-- の後ろは 1 つずつそのまま渡し、2 つ目の -- も Playwright のもの", () => {
    const e2e = ["-g", '相棒 "引用" | 空白', "--", "x"];
    expect(parseVerifyArgs(["--", ...e2e]).e2eArgs).toEqual(e2e);
  });

  test("-- より前の知らないオプションは知らせる", () => {
    expect(parseVerifyArgs(["--no-e2ee", "-g", "x"]).unknown).toEqual(["--no-e2ee", "-g", "x"]);
  });
});

describe("Playwright の起動", () => {
  // --list はサーバーを起動せず、絞り込みの結果だけを出す。
  // 区切りの | と引用符と空白がシェルに解釈されると、別の絞り込みになるか起動に失敗する
  const list = (...args: string[]) => {
    const { file, args: argv } = playwrightCommand(["--list", "--project=desktop", ...args]);
    const r = spawnSync(file, argv, { encoding: "utf8" });
    return { status: r.status, out: r.stdout + r.stderr };
  };

  test("日本語・空白・引用符・| を含む絞り込みが、そのまま 1 つの引数として届く", () => {
    const r = list("-g", '相棒 押すと|"存在しない 引用"');
    expect(r.status).toBe(0);
    expect(r.out).toContain("相棒 › 押すと反応し");
    expect(r.out).toMatch(/Total: 1 test in 1 file/);
  });

  test("ファイルの指定も渡る", () => {
    const r = list("tests/e2e/history.spec.ts");
    expect(r.status).toBe(0);
    expect(r.out).toContain("history.spec.ts");
    expect(r.out).not.toContain("navigation.spec.ts");
  });
}, 60_000);
