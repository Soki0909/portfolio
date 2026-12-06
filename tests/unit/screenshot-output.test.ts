import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { MANIFEST, openOutput } from "../../scripts/screenshot-output.mjs";

let out: string;
const put = (rel: string, text = rel) => {
  const path = join(out, ...rel.split("/"));
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
};
const has = (rel: string) => existsSync(join(out, ...rel.split("/")));
const manifest = () =>
  (JSON.parse(readFileSync(join(out, MANIFEST), "utf8")) as { files: string[] }).files;

/** screenshots.mjs と同じ手順で 1 回分を出力する */
const run = (names: string[], options?: { legacy?: boolean }) => {
  const output = openOutput(out, options);
  const conflicts = output.conflicts(
    names
      .map((base) => ({ dir: "sheets", base, split: true }))
      .concat(names.map((base) => ({ dir: "full", base, split: false }))),
  );
  if (conflicts.length > 0) return { conflicts, removed: 0 };
  const removed = output.clean();
  for (const base of names) {
    put(`full/${base}.png`, "new");
    output.record(`full/${base}.png`);
    put(`sheets/${base}.png`, "new");
    output.record(`sheets/${base}.png`);
  }
  return { conflicts, removed };
};

beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), "screenshots スペース 日本語-"));
});
afterEach(() => {
  rmSync(out, { recursive: true, force: true });
});

describe("スクリーンショットの出力先", () => {
  test("既存の出力先にある利用者のファイルを残す", () => {
    put("memo.txt");
    put("full/notes.png");
    put("sheets/compare/before.png");
    put("other/home@375.png");

    expect(run(["home@375"]).conflicts).toEqual([]);

    for (const f of [
      "memo.txt",
      "full/notes.png",
      "sheets/compare/before.png",
      "other/home@375.png",
    ])
      expect(readFileSync(join(out, ...f.split("/")), "utf8")).toBe(f);
    expect(manifest()).toEqual(["full/home@375.png", "sheets/home@375.png"]);
  });

  test("同じ出力先で再生成すると、前回の出力だけを入れ替える", () => {
    put("memo.txt");
    run(["home@375", "works@375"]);
    const second = run(["home@375"]);

    expect(second.removed).toBe(4);
    expect(has("full/home@375.png")).toBe(true);
    expect(has("full/works@375.png")).toBe(false);
    expect(has("sheets/works@375.png")).toBe(false);
    expect(has("memo.txt")).toBe(true);
    expect(manifest()).toEqual(["full/home@375.png", "sheets/home@375.png"]);
  });

  test("記録にない同名のファイルがあれば、何も消さずに止める", () => {
    put("sheets/home@375-2.png", "mine");
    run(["works@375"]);
    put("full/home@375.png", "mine");

    const { conflicts } = run(["home@375"]);

    expect(conflicts.sort()).toEqual(["full/home@375.png", "sheets/home@375-2.png"]);
    expect(readFileSync(join(out, "full", "home@375.png"), "utf8")).toBe("mine");
    expect(has("full/works@375.png")).toBe(true);
  });

  test("記録の外を指す項目は消さない", () => {
    put("memo.txt");
    put("full/a@375.png");
    writeFileSync(
      join(out, MANIFEST),
      JSON.stringify({
        files: ["../outside.png", "memo.txt", "full/../memo.txt", "full/a@375.png"],
      }),
    );

    expect(openOutput(out).clean()).toBe(1);
    expect(has("memo.txt")).toBe(true);
    expect(has("full/a@375.png")).toBe(false);
  });

  test("記録のない既定の出力先では、前の版の出力を引き継いで消す", () => {
    put("full/home@375.png", "old");
    put("sheets/home@375-2.png", "old");
    put("sheets/notes.png");
    put("memo.txt");

    expect(run(["home@375"]).conflicts).toEqual(
      expect.arrayContaining(["full/home@375.png", "sheets/home@375-2.png"]),
    );

    const output = openOutput(out, { legacy: true });
    expect(output.adopted).toBe(2);
    expect(output.clean()).toBe(2);
    expect(has("sheets/home@375-2.png")).toBe(false);
    expect(has("sheets/notes.png")).toBe(true);
    expect(has("memo.txt")).toBe(true);
  });
});
