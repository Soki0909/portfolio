import { expect, test } from "vitest";
import { buildHistory, type EventInput, type PeriodInput } from "../../src/lib/history";

const periods: PeriodInput[] = [
  {
    ref: "works/a",
    title: "A",
    href: "/works/a",
    lane: "dev",
    label: "2026年8月〜",
    start: "2026-08",
    end: null,
    approximate: false,
  },
  {
    ref: "activities/b",
    title: "B",
    href: "/activities/b",
    lane: "org",
    label: "2022年〜2024年",
    start: "2022",
    end: "2024",
    approximate: true,
  },
];
const events: EventInput[] = [
  {
    id: "e1",
    title: "受賞",
    lane: "award",
    start: "2026-08-22",
    planned: false,
    ref: "works/a",
    href: "/works/a",
    targetTitle: "A",
  },
  {
    id: "e2",
    title: "進学",
    lane: "career",
    start: "2027-04",
    planned: true,
    href: "/about",
    targetTitle: "About",
  },
];

const data = buildHistory(periods, events, { today: "2026-12-03", chartStartYear: 2023 });

test("年表は新しい順で、年の一覧を持つ", () => {
  expect(data.entries.map((e) => e.key)).toEqual([
    "event:e2",
    "event:e1",
    "period:works/a",
    "period:activities/b",
  ]);
  expect(data.years).toEqual([2027, 2026, 2022]);
});

test("継続中の期間は今日まで、軸より前の開始は切る", () => {
  const a = data.chart.bars.find((b) => b.ref === "works/a")!;
  const b = data.chart.bars.find((b) => b.ref === "activities/b")!;
  expect(a.ongoing).toBe(true);
  expect(a.left + a.width).toBeCloseTo(data.chart.todayLeft);
  expect(b.clippedStart).toBe(true);
  expect(b.left).toBe(0);
});

test("軸は予定の年まで含む", () => {
  expect(data.chart.endYear).toBe(2027);
  for (const m of data.chart.marks) {
    expect(m.left).toBeGreaterThanOrEqual(0);
    expect(m.left).toBeLessThanOrEqual(1);
  }
});

test("表示範囲：全期間・前年から・今年。位置は軸の起点からの月数", () => {
  const { ranges, span, today, ticks } = data.chart;
  expect(ranges.map((r) => r.key)).toEqual(["all", "2025-", "2026"]);
  // 軸は 2023 年 1 月から 2027 年末まで
  expect(span).toBe(5 * 12);
  expect(ranges[2]).toMatchObject({ start: 36, end: 48 });
  expect(today).toBeGreaterThan(46);
  expect(ticks.filter((t) => t.month === 1).map((t) => t.year)).toEqual([
    2023, 2024, 2025, 2026, 2027,
  ]);
  const a = data.chart.bars.find((b) => b.ref === "works/a")!;
  expect(a.s).toBe(3 * 12 + 7);
  expect(a.e).toBeCloseTo(today);
});

test("保守・運用に移った位置を棒の中の割合で持つ", () => {
  const withMaintenance = buildHistory(
    [{ ...periods[0]!, start: "2026-01", maintenanceFrom: "2026-07" }],
    [],
    { today: "2026-12-31", chartStartYear: 2023 },
  );
  const bar = withMaintenance.chart.bars[0]!;
  // 2026年1月〜12月末の12か月のうち、7月の始まり（6か月目）で切り替わる
  expect(bar.maintenanceSplit).toBeCloseTo(0.5);
  expect(data.chart.bars.every((b) => b.maintenanceSplit === undefined)).toBe(true);
});
