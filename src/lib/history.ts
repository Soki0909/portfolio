/**
 * History の表示データを作る純粋関数。
 * 期間は作品・活動の period から、出来事は events から作り、同じレコードを二重に管理しない。
 *
 * 表示は縦の時間軸（上が新しい）。1 か月を超える期間は縦の線（レール）として列に割り当て、
 * その作品・活動の出来事はレールの上の点にする。項目のある行だけが高さを持ち、空いた月は短い空白に詰める。
 */
import type { LaneKey } from "../data/lanes";
import { formatRange, toMonthPosition, yearOf } from "./dates";

export interface PeriodInput {
  ref: string;
  title: string;
  href: string;
  lane: LaneKey;
  label: string;
  start: string;
  end: string | null;
  approximate: boolean;
  /** この時期から保守・運用（新しい開発はしていない） */
  maintenanceFrom?: string | undefined;
}

export interface EventInput {
  id: string;
  title: string;
  lane: LaneKey;
  start: string;
  end?: string | undefined;
  dateLabel?: string | undefined;
  planned: boolean;
  /** 関連する作品・活動の ref（"works/screact"） */
  ref?: string | undefined;
  href: string;
  /** 参照先の名前（作品・活動名、または About 等） */
  targetTitle: string;
}

export interface TimelineEntry {
  kind: "period" | "event";
  key: string;
  year: number;
  /** 並び替え用（月単位の位置） */
  sortKey: number;
  dateText: string;
  title: string;
  lane: LaneKey;
  href: string;
  ref?: string | undefined;
  targetTitle?: string | undefined;
  planned: boolean;
  ongoing: boolean;
  approximate: boolean;
}

/** レール（期間の縦線）のうち、ある行を通る部分 */
export interface RailSegment {
  col: number;
  ref: string;
  lane: LaneKey;
  /** この行で始まる（点から上へ伸びる） */
  start: boolean;
  /** この行で終わる（上端に横棒） */
  cap: boolean;
  /** 継続中で、この行（現在）から上へ伸び続ける（上端に矢印） */
  arrow: boolean;
  /** 保守・運用の期間 */
  maintenance: boolean;
  /** 時期が目安 */
  approximate: boolean;
}

interface RowBase {
  segments: RailSegment[];
}
export type GraphRow =
  | (RowBase & { type: "year"; year: number })
  | (RowBase & { type: "now"; label: string })
  | (RowBase & { type: "gap"; months: number })
  | (RowBase & {
      type: "entry";
      entry: TimelineEntry;
      /** 点を置く列（0 は軸） */
      col: number;
      glyph: "start" | "award" | "event" | "planned";
      /** 期間の行：その作品・活動の受賞・発表の数 */
      awards: number;
    });

export interface HistoryData {
  years: number[];
  entries: TimelineEntry[];
  graph: {
    /** 列の数（軸を含む） */
    columns: number;
    rows: GraphRow[];
  };
}

export interface BuildOptions {
  /** 継続中の期間の上端に使う日（"YYYY-MM-DD"） */
  today: string;
}

/** これ以下の長さ（月）の期間はレールを引かず、軸の上の点にする */
const SHORT = 1.05;

interface Rail {
  ref: string;
  lane: LaneKey;
  col: number;
  s: number;
  e: number;
  ongoing: boolean;
  approximate: boolean;
  maintenance?: number | undefined;
}

export function buildHistory(
  periods: PeriodInput[],
  events: EventInput[],
  opts: BuildOptions,
): HistoryData {
  const todayPos = toMonthPosition(opts.today, "end");
  const entries: TimelineEntry[] = [
    ...periods.map((p): TimelineEntry => ({
      kind: "period",
      key: `period:${p.ref}`,
      year: yearOf(p.start),
      sortKey: toMonthPosition(p.start, "start"),
      dateText: p.label,
      title: p.title,
      lane: p.lane,
      href: p.href,
      ref: p.ref,
      planned: false,
      ongoing: p.end === null,
      approximate: p.approximate,
    })),
    ...events.map((e): TimelineEntry => ({
      kind: "event",
      key: `event:${e.id}`,
      year: yearOf(e.start),
      sortKey: toMonthPosition(e.start, "start"),
      dateText: e.dateLabel ?? formatRange(e.start, e.end),
      title: e.title,
      lane: e.lane,
      href: e.href,
      ref: e.ref,
      targetTitle: e.targetTitle,
      planned: e.planned,
      ongoing: false,
      approximate: false,
    })),
  ];
  // 新しい順。同じ時期なら出来事を先、期間（開始）を後に
  entries.sort(
    (a, b) =>
      b.sortKey - a.sortKey ||
      (a.kind === b.kind ? 0 : a.kind === "event" ? -1 : 1) ||
      a.title.localeCompare(b.title, "ja"),
  );
  const years = [...new Set(entries.map((e) => e.year))].sort((a, b) => b - a);

  // レールの列：開始の早い順に、空いている一番左の列へ（列 0 は軸）
  const rails: Rail[] = periods
    .map((p) => ({
      ref: p.ref,
      lane: p.lane,
      col: 0,
      s: toMonthPosition(p.start, "start"),
      e: p.end === null ? todayPos : toMonthPosition(p.end, "end"),
      ongoing: p.end === null,
      approximate: p.approximate,
      maintenance: p.maintenanceFrom ? toMonthPosition(p.maintenanceFrom, "start") : undefined,
    }))
    .filter((r) => r.e - r.s > SHORT)
    .sort((a, b) => a.s - b.s || b.e - a.e || a.ref.localeCompare(b.ref));
  const colEnd: number[] = [];
  for (const r of rails) {
    let c = colEnd.findIndex((end) => end <= r.s);
    if (c < 0) c = colEnd.length;
    colEnd[c] = r.ongoing ? Infinity : r.e;
    r.col = c + 1;
  }
  const railOf = new Map(rails.map((r) => [r.ref, r]));
  const awardsOf = (ref: string) =>
    events.filter((e) => e.ref === ref && e.lane === "award").length;

  // 行（位置 t の新しい順）。年の見出しはその年の項目の上、現在は今日の位置
  type Draft =
    | { type: "year"; t: number; year: number }
    | { type: "now"; t: number }
    | { type: "gap"; t: number; months: number }
    | { type: "entry"; t: number; entry: TimelineEntry };
  const drafts: Draft[] = [
    ...entries.map((entry): Draft => ({ type: "entry", t: entry.sortKey, entry })),
    { type: "now", t: todayPos },
  ];
  const rank = (d: Draft) => (d.type === "year" ? -2 : d.type === "now" ? -1 : 0);
  for (const y of new Set(drafts.map((d) => Math.floor(d.t / 12))))
    drafts.push({ type: "year", t: (y + 1) * 12 - 1e-6, year: y });
  // 同じ位置では、年の見出し → 現在 → 項目（項目どうしは entries の順を保つ）
  const order = new Map(entries.map((e, i) => [e.key, i]));
  drafts.sort(
    (a, b) =>
      b.t - a.t ||
      rank(a) - rank(b) ||
      (a.type === "entry" && b.type === "entry"
        ? order.get(a.entry.key)! - order.get(b.entry.key)!
        : 0),
  );

  // 空いた月を詰める（年の見出しの直後は入れない）
  const withGaps: Draft[] = [];
  drafts.forEach((d, i) => {
    withGaps.push(d);
    const next = drafts[i + 1];
    if (!next || d.type === "year") return;
    const bottom = next.type === "year" ? (next.year + 1) * 12 : Math.floor(next.t) + 1;
    const months = Math.floor(d.t) - bottom;
    if (months >= 1) withGaps.push({ type: "gap", t: (d.t + next.t) / 2, months });
  });

  // レールが通る行：開始行より上で、終わりより前。継続中は「現在」の行まで
  const startRow = new Map<string, number>();
  withGaps.forEach((d, i) => {
    if (d.type === "entry" && d.entry.kind === "period" && d.entry.ref)
      startRow.set(d.entry.ref, i);
  });
  const passes = (r: Rail, i: number): boolean => {
    const d = withGaps[i];
    const s = startRow.get(r.ref);
    if (!d || s === undefined || i >= s) return false;
    return d.t < r.e || (r.ongoing && d.type === "now");
  };
  const segmentsAt = (i: number): RailSegment[] => {
    const d = withGaps[i]!;
    const out: RailSegment[] = [];
    for (const r of rails) {
      const start = startRow.get(r.ref) === i;
      if (!start && !passes(r, i)) continue;
      const top = !passes(r, i - 1);
      out.push({
        col: r.col,
        ref: r.ref,
        lane: r.lane,
        start,
        cap: top && !(r.ongoing && d.type === "now"),
        arrow: top && r.ongoing && d.type === "now",
        maintenance: r.maintenance !== undefined && d.t >= r.maintenance,
        approximate: r.approximate,
      });
    }
    return out;
  };

  const rows: GraphRow[] = withGaps.map((d, i): GraphRow => {
    const segments = segmentsAt(i);
    if (d.type === "year") return { type: "year", year: d.year, segments };
    if (d.type === "gap") return { type: "gap", months: d.months, segments };
    if (d.type === "now")
      return { type: "now", label: formatRange(opts.today.slice(0, 7)), segments };
    const e = d.entry;
    const rail = e.ref ? railOf.get(e.ref) : undefined;
    return {
      type: "entry",
      entry: e,
      col: rail?.col ?? 0,
      glyph:
        e.kind === "period"
          ? "start"
          : e.planned
            ? "planned"
            : e.lane === "award"
              ? "award"
              : "event",
      awards: e.kind === "period" && e.ref ? awardsOf(e.ref) : 0,
      segments,
    };
  });

  return { years, entries, graph: { columns: colEnd.length + 1, rows } };
}
