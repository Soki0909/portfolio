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
