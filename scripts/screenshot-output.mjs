/**
 * スクリーンショットの出力先の管理（scripts/screenshots.mjs から使う）。
 *
 * 出力先には利用者のファイルがあり得るので、フォルダーごとは消さない。
 * このツールが書いたファイルを出力先の記録（MANIFEST）に残し、再生成の前にはその分だけを消す。
 * 記録にない同名のファイルがあるときは、上書きせずに止める。
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const MANIFEST = ".screenshots.json";
export const DIRS = ["full", "sheets"];

/** 記録に書けるのは full/・sheets/ 直下の PNG だけ（記録が書き換えられても外へは及ばない） */
const OWNABLE = /^(full|sheets)\/[^/\\]+\.png$/;
/** このツールの名前の付け方（ページ@幅.png、一覧の分割は -n） */
const TOOL_NAME = /^(full|sheets)\/[^/\\]+@\d+(-\d+)?\.png$/;

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 出力先の full/・sheets/ 直下にあるファイル */
function listFiles(out) {
  return DIRS.flatMap((dir) => {
    const path = join(out, dir);
    if (!existsSync(path)) return [];
    return readdirSync(path, { withFileTypes: true })
      .filter((d) => d.isFile())
      .map((d) => `${dir}/${d.name}`);
  });
}

/** 前回このツールが書いたファイル。記録がなければ null */
function readManifest(out) {
  const path = join(out, MANIFEST);
  if (!existsSync(path)) return null;
  const data = JSON.parse(readFileSync(path, "utf8"));
  const files = Array.isArray(data?.files) ? data.files : [];
  return new Set(files.filter((f) => typeof f === "string" && OWNABLE.test(f)));
}

/**
 * 出力先を開く。
 * @param {string} out 出力先
 * @param {{ legacy?: boolean }} [options] legacy: 記録がないとき、ツールの名前の付け方に合う
 *   ファイルを前回の出力とみなす。記録を残す前の版はフォルダーごと作り直していたので、
 *   既定の出力先にある同じ名前の付け方のファイルはその版が書いたもの。
 */
export function openOutput(out, { legacy = false } = {}) {
  const recorded = readManifest(out);
  const adopted =
    recorded === null && legacy ? listFiles(out).filter((f) => TOOL_NAME.test(f)) : [];
  const owned = new Set([...(recorded ?? []), ...adopted]);
  const written = [];

  const save = () =>
    writeFileSync(join(out, MANIFEST), `${JSON.stringify({ files: written }, null, 2)}\n`);

  return {
    /** 記録がなかった既定の出力先で、前回の出力とみなしたファイルの数 */
    adopted: adopted.length,

    /**
     * 今回書く予定の名前と重なる、記録にないファイル（利用者のファイル）。
     * @param {{ dir: string, base: string, split?: boolean }[]} targets
     *   base は拡張子なしの名前。split は一覧の分割（base-n.png）も含める
     */
    conflicts(targets) {
      const patterns = targets.map(
        ({ dir, base, split }) =>
          new RegExp(`^${escape(dir)}/${escape(base)}${split ? "(-\\d+)?" : ""}\\.png$`),
      );
      return listFiles(out).filter((f) => !owned.has(f) && patterns.some((p) => p.test(f)));
    },

    /** 前回の出力だけを消し、出力先のフォルダーを用意する。消したファイルの数を返す */
    clean() {
      let removed = 0;
      for (const f of owned) {
        const path = join(out, ...f.split("/"));
        if (existsSync(path)) {
          rmSync(path, { force: true });
          removed++;
        }
      }
      owned.clear();
      for (const dir of DIRS) mkdirSync(join(out, dir), { recursive: true });
      save();
      return removed;
    },

    /** 書いたファイルを記録する。途中で止まっても次の再生成で消せるよう、1 枚ごとに残す */
    record(rel) {
      if (!OWNABLE.test(rel)) throw new Error(`記録できないファイル名です：${rel}`);
      written.push(rel);
      save();
    },
  };
}
