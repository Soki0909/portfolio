/**
 * History の表示データを作る純粋関数。
 * 期間は作品・活動の period から、出来事は events から作り、同じレコードを二重に管理しない。
 */
import type { LaneKey } from "../data/lanes";
import { compareDates, formatRange, toMonthPosition, yearOf } from "./dates";

export interface PeriodInput {
  ref: string;
  title: string;
  href: string;
  lane: LaneKey;
  label: string;
  start: string;
  end: string | null;
  approximate: boolean;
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
  /** 並び替え用 */
  sortKey: number;
  dateText: string;
  title: string;
  lane: LaneKey;
  href: string;
  ref?: string | undefined;
  targetTitle?: string | undefined;
  planned: boolean;
  ongoing: boolean;
}

export interface ChartBar {
  key: string;
  ref: string;
  title: string;
  href: string;
  lane: LaneKey;
  label: string;
  /** 軸全体に対する割合（0〜1） */
  left: number;
  width: number;
  approximate: boolean;
  ongoing: boolean;
  clippedStart: boolean;
}

export interface ChartMark {
  key: string;
  ref?: string | undefined;
  title: string;
  href: string;
  lane: LaneKey;
  dateText: string;
  left: number;
  width: number;
  planned: boolean;
}

export interface HistoryData {
  years: number[];
  entries: TimelineEntry[];
  chart: {
    startYear: number;
    endYear: number;
    bars: ChartBar[];
    marks: ChartMark[];
    todayLeft: number;
  };
}

export interface BuildOptions {
  /** 継続中の期間の右端に使う日（"YYYY-MM-DD"） */
  today: string;
  /** チャートの左端の年。これより前に始まる期間は左端で切る */
  chartStartYear: number;
}

export function buildHistory(
  periods: PeriodInput[],
  events: EventInput[],
  opts: BuildOptions,
): HistoryData {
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

  const latest = Math.max(
    ...entries.map((e) => e.year),
    ...periods.filter((p) => p.end).map((p) => yearOf(p.end!)),
    yearOf(opts.today),
  );
  const axisStart = opts.chartStartYear * 12;
  const axisEnd = (latest + 1) * 12;
  const span = axisEnd - axisStart;
  const ratio = (pos: number) => Math.min(1, Math.max(0, (pos - axisStart) / span));
  const todayPos = toMonthPosition(opts.today, "end");

  const bars: ChartBar[] = [...periods]
    .sort((a, b) => compareDates(a.start, b.start))
    .map((p) => {
      const startPos = toMonthPosition(p.start, "start");
      const endPos = p.end === null ? todayPos : toMonthPosition(p.end, "end");
      const left = ratio(startPos);
      return {
        key: `period:${p.ref}`,
        ref: p.ref,
        title: p.title,
        href: p.href,
        lane: p.lane,
        label: p.label,
        left,
        width: Math.max(ratio(endPos) - left, 0),
        approximate: p.approximate,
        ongoing: p.end === null,
        clippedStart: startPos < axisStart,
      };
    });

  const marks: ChartMark[] = [...events]
    .sort((a, b) => compareDates(a.start, b.start))
    .map((e) => {
      const left = ratio(toMonthPosition(e.start, "start"));
      const right = e.end ? ratio(toMonthPosition(e.end, "end")) : left;
      return {
        key: `event:${e.id}`,
        ref: e.ref,
        title: e.title,
        href: e.href,
        lane: e.lane,
        dateText: e.dateLabel ?? formatRange(e.start, e.end),
        left,
        width: Math.max(right - left, 0),
        planned: e.planned,
      };
    });

  return {
    years,
    entries,
    chart: {
      startYear: opts.chartStartYear,
      endYear: latest,
      bars,
      marks,
      todayLeft: ratio(todayPos),
    },
  };
}
