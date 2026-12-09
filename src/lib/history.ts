/**
 * History の表示データを作る純粋関数。
 * 期間は作品・活動の period から、出来事は events から作り、同じレコードを二重に管理しない。
 *
 * 表示は「年ごとの章」。各年に 12 か月の目盛りを引き、その年に取り組んでいた作品・活動を横棒で、
 * その作品・活動の出来事（受賞など）を棒の上の印で示す。出来事の一覧は棒の下に新しい順で並べる。
 * 分類は 3 つだけ（作品・活動・受賞）。凡例を読まなくても分かるよう、棒は「作品」「活動」の見出しの下に分ける。
 */
import type { LaneKey } from "../data/lanes";
import { formatRange, toMonthPosition, yearOf } from "./dates";

export interface PeriodInput {
  ref: string;
  title: string;
  href: string;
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
  /** 賞ではない受賞・発表（展示・発表・決勝進出など） */
  showcase?: boolean | undefined;
  /** 関連する作品・活動の ref（"works/screact"） */
  ref?: string | undefined;
  href: string;
  /** 参照先の名前（作品・活動名、または About 等） */
  targetTitle: string;
}

/** 表示の分類。作品（制作・発信）／活動（企画運営・その他・経歴）／受賞（受賞・発表） */
export const GROUPS = [
  { key: "work", label: "作品" },
  { key: "act", label: "活動" },
  { key: "award", label: "受賞・発表" },
] as const;
export type Group = (typeof GROUPS)[number]["key"];

export function groupOfLane(lane: LaneKey): Group {
  if (lane === "award") return "award";
  if (lane === "dev" || lane === "output") return "work";
  return "act";
}

/** 棒の上の印（その年にあった、その作品・活動の出来事） */
export interface BarMark {
  id: string;
  title: string;
  /** 年の中の位置（0〜12、月単位） */
  at: number;
  award: boolean;
}

export interface YearBar {
  ref: string;
  title: string;
  href: string;
  group: "work" | "act";
  /** 原稿の期間の表記 */
  label: string;
  /** 年の中の位置（0〜12、月単位） */
  from: number;
  to: number;
  /** 前の年から続いている */
  fromBefore: boolean;
  /** 次の年へ続く（継続中で今年が今日の年なら false、ongoing が true） */
  toAfter: boolean;
  /** 継続中で、この年の棒の右端が今日 */
  ongoing: boolean;
  approximate: boolean;
  marks: BarMark[];
}

export interface YearEvent {
  key: string;
  title: string;
  href: string;
  ref?: string | undefined;
  targetTitle: string;
  group: Group;
  award: boolean;
  planned: boolean;
  dateText: string;
}

export interface YearBlock {
  year: number;
  bars: YearBar[];
  events: YearEvent[];
  /** 今日の年なら、年の中の今日の位置 */
  now?: number | undefined;
}

export interface HistoryData {
  /** 新しい順 */
  years: number[];
  blocks: YearBlock[];
}

export interface BuildOptions {
  /** 継続中の期間の右端に使う日（"YYYY-MM-DD"） */
  today: string;
}

/** 日付の中央の位置。月までの日付（"2026-01"）は月の中央として、印の位置と並びに使う（#160） */
function midOf(date: string): number {
  return (toMonthPosition(date, "start") + toMonthPosition(date, "end")) / 2;
}

export function buildHistory(
  periods: PeriodInput[],
  events: EventInput[],
  opts: BuildOptions,
): HistoryData {
  const todayPos = toMonthPosition(opts.today, "end");
  const todayYear = yearOf(opts.today);

  const spans = periods.map((p) => ({
    p,
    s: toMonthPosition(p.start, "start"),
    e:
      // 継続中は今日まで（今月に始めたものも NOW の線を越えない。#193）。まだ始まっていなければ始まりの月の終わりまで
      p.end === null
        ? todayPos > toMonthPosition(p.start, "start")
          ? todayPos
          : toMonthPosition(p.start, "end")
        : toMonthPosition(p.end, "end"),
  }));

  const yearSet = new Set<number>(events.map((e) => yearOf(e.start)));
  for (const { s, e } of spans)
    for (let y = Math.floor(s / 12); y <= Math.floor((e - 1e-9) / 12); y++) yearSet.add(y);
  const years = [...yearSet].sort((a, b) => b - a);

  const blocks = years.map((year): YearBlock => {
    const y0 = year * 12;
    const y1 = y0 + 12;
    const clamp = (v: number) => Math.min(12, Math.max(0, v - y0));

    const bars = spans
      .filter(({ s, e }) => s < y1 && e > y0)
      .map(({ p, s, e }): YearBar => {
        const ongoing = p.end === null && e > y0 && e <= y1 && year === todayYear;
        return {
          ref: p.ref,
          title: p.title,
          href: p.href,
          group: p.ref.startsWith("works/") ? "work" : "act",
          label: p.label,
          from: clamp(s),
          to: clamp(e),
          fromBefore: s < y0,
          toAfter: e > y1,
          ongoing,
          approximate: p.approximate,
          marks: events
            .filter((ev) => ev.ref === p.ref && yearOf(ev.start) === year && !ev.planned)
            .map((ev) => ({
              id: ev.id,
              title: ev.title,
              // 月までの日付は月の中央、日付まであればその日
              at: clamp(midOf(ev.start)),
              award: ev.lane === "award" && !ev.showcase,
            })),
        };
      })
      // 始まりの早い順（階段状に並ぶ）。同じなら長い方を上に
      .sort((a, b) => a.from - b.from || b.to - a.to || a.title.localeCompare(b.title, "ja"));

    const yearEvents = events
      .filter((ev) => yearOf(ev.start) === year)
      .sort((a, b) => midOf(b.start) - midOf(a.start) || a.title.localeCompare(b.title, "ja"))
      .map((ev): YearEvent => ({
        key: `event:${ev.id}`,
        title: ev.title,
        href: ev.href,
        ref: ev.ref,
        targetTitle: ev.targetTitle,
        group: groupOfLane(ev.lane),
        award: ev.lane === "award" && !ev.showcase,
        planned: ev.planned,
        dateText: ev.dateLabel ?? formatRange(ev.start, ev.end),
      }));

    return {
      year,
      bars,
      events: yearEvents,
      now: year === todayYear ? clamp(todayPos) : undefined,
    };
  });

  return { years, blocks };
}
