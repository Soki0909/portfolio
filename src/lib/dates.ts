/**
 * 精度の異なる日付文字列（"2026"、"2026-08"、"2026-08-22"）の扱い。
 * astro:content に依存しない純粋関数にして単体テストする。
 */

export type Precision = "year" | "month" | "day";

export interface PartialDate {
  year: number;
  month?: number;
  day?: number;
  precision: Precision;
}

export function parsePartialDate(value: string): PartialDate {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
  if (!m) throw new Error(`日付の形式が不正です: ${value}`);
  const year = Number(m[1]);
  if (m[3]) return { year, month: Number(m[2]), day: Number(m[3]), precision: "day" };
  if (m[2]) return { year, month: Number(m[2]), precision: "month" };
  return { year, precision: "year" };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "2026.08.22" / "2026.08" / "2026" */
export function formatPartialDate(value: string): string {
  const d = parsePartialDate(value);
  if (d.precision === "day") return `${d.year}.${pad(d.month!)}.${pad(d.day!)}`;
  if (d.precision === "month") return `${d.year}.${pad(d.month!)}`;
  return String(d.year);
}

/**
 * 範囲の表示。同じ年・月の重複は省く。
 * 2026-10-16〜2026-10-18 → "2026.10.16〜10.18"、2020-04〜2023-03 → "2020.04〜2023.03"
 */
export function formatRange(start: string, end?: string | null): string {
  const from = formatPartialDate(start);
  if (end === undefined) return from;
  if (end === null) return `${from}〜`;
  if (end === start) return from;
  const s = parsePartialDate(start);
  const e = parsePartialDate(end);
  let to = formatPartialDate(end);
  if (s.year === e.year && e.precision !== "year") {
    to = to.slice(5); // 年を省く
    if (s.month === e.month && e.precision === "day" && s.precision === "day") to = to.slice(3);
  }
  return `${from}〜${to}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * 時間軸上の位置（0 年 1 月からの月数、小数あり）。
 * edge="start" は単位の始まり、edge="end" は単位の終わり（2026-08 の end は 9 月の頭）。
 */
export function toMonthPosition(value: string, edge: "start" | "end"): number {
  const d = parsePartialDate(value);
  const base = d.year * 12;
  if (d.precision === "year") return edge === "start" ? base : base + 12;
  const m = base + (d.month! - 1);
  if (d.precision === "month") return edge === "start" ? m : m + 1;
  const dim = daysInMonth(d.year, d.month!);
  return edge === "start" ? m + (d.day! - 1) / dim : m + d.day! / dim;
}

/** Date → "YYYY-MM-DD" */
export function toIsoDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 並び替え用。精度が粗いものは単位の始まりとして比較する */
export function compareDates(a: string, b: string): number {
  return toMonthPosition(a, "start") - toMonthPosition(b, "start");
}

/** 年（表示のグループ化に使う） */
export function yearOf(value: string): number {
  return parsePartialDate(value).year;
}
