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
  /** 軸の起点からの月数（表示範囲を切り替えるときの位置計算に使う） */
  s: number;
  e: number;
  approximate: boolean;
  ongoing: boolean;
  clippedStart: boolean;
  /** 保守・運用に移った位置（棒の左端からの割合 0〜1）。なければ undefined */
  maintenanceSplit?: number | undefined;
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
  /** 軸の起点からの月数 */
  s: number;
  e: number;
  planned: boolean;
}

/** チャートの表示範囲（軸の起点からの月数） */
export interface ChartRange {
  key: string;
  label: string;
  start: number;
  end: number;
}

/** 目盛り（軸の起点からの月数）。month が 1 なら年の区切り */
export interface ChartTick {
  pos: number;
  year: number;
  month: number;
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
    /** 軸全体の月数 */
    span: number;
    /** 軸の起点からの「今日」の位置（月数） */
    today: number;
    ticks: ChartTick[];
    /** 表示範囲の候補。最初が全期間 */
    ranges: ChartRange[];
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
  /** 軸の起点からの月数（軸の範囲に収める） */
  const rel = (pos: number) => Math.min(span, Math.max(0, pos - axisStart));
  const todayPos = toMonthPosition(opts.today, "end");

  const bars: ChartBar[] = [...periods]
    .sort((a, b) => compareDates(a.start, b.start))
    .map((p) => {
      const startPos = toMonthPosition(p.start, "start");
      const endPos = p.end === null ? todayPos : toMonthPosition(p.end, "end");
      const left = ratio(startPos);
      const maintenancePos = p.maintenanceFrom
        ? toMonthPosition(p.maintenanceFrom, "start")
        : undefined;
      const maintenanceSplit =
        maintenancePos !== undefined && endPos > startPos
          ? Math.min(1, Math.max(0, (maintenancePos - startPos) / (endPos - startPos)))
          : undefined;
      return {
        key: `period:${p.ref}`,
        ref: p.ref,
        title: p.title,
        href: p.href,
        lane: p.lane,
        label: p.label,
        left,
        width: Math.max(ratio(endPos) - left, 0),
        s: rel(startPos),
        e: rel(endPos),
        approximate: p.approximate,
        ongoing: p.end === null,
        clippedStart: startPos < axisStart,
        maintenanceSplit,
      };
    });

  const marks: ChartMark[] = [...events]
    .sort((a, b) => compareDates(a.start, b.start))
    .map((e) => {
      const startPos = toMonthPosition(e.start, "start");
      const endPos = e.end ? toMonthPosition(e.end, "end") : startPos;
      const left = ratio(startPos);
      const right = ratio(endPos);
      return {
        s: rel(startPos),
        e: rel(endPos),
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
      span,
      today: rel(todayPos),
      ticks: buildTicks(opts.chartStartYear, latest),
      ranges: buildRanges(axisStart, axisEnd, yearOf(opts.today)),
    },
  };
}

/** 年の区切りと各月の目盛り */
function buildTicks(startYear: number, endYear: number): ChartTick[] {
  const ticks: ChartTick[] = [];
  for (let y = startYear; y <= endYear; y++) {
    for (let m = 1; m <= 12; m++)
      ticks.push({ pos: (y - startYear) * 12 + (m - 1), year: y, month: m });
  }
  return ticks;
}

/**
 * 表示範囲の候補：全期間、前年から、今年。
 * 活動が直近に集中するため、月単位で重なりを読めるようにする。
 */
function buildRanges(axisStart: number, axisEnd: number, thisYear: number): ChartRange[] {
  const at = (year: number) => Math.max(0, year * 12 - axisStart);
  const ranges: ChartRange[] = [
    { key: "all", label: "全期間", start: 0, end: axisEnd - axisStart },
  ];
  if (at(thisYear - 1) > 0) {
    ranges.push({
      key: `${thisYear - 1}-`,
      label: `${thisYear - 1}年〜`,
      start: at(thisYear - 1),
      end: axisEnd - axisStart,
    });
  }
  ranges.push({
    key: String(thisYear),
    label: `${thisYear}年`,
    start: at(thisYear),
    end: at(thisYear + 1),
  });
  return ranges;
}
