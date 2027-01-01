import { expect, test } from "vitest";
import {
  buildHistory,
  groupOfLane,
  type EventInput,
  type PeriodInput,
} from "../../src/lib/history";

const periods: PeriodInput[] = [
  {
    ref: "works/a",
    title: "A",
    href: "/works/a",
    label: "2026年8月〜",
    start: "2026-08",
    end: null,
    approximate: false,
  },
  {
    ref: "activities/b",
    title: "B",
    href: "/activities/b",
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

const data = buildHistory(periods, events, { today: "2026-12-03" });
const block = (y: number) => data.blocks.find((b) => b.year === y)!;

test("年は新しい順。期間がまたぐ年（出来事のない年）も章になる", () => {
  expect(data.years).toEqual([2027, 2026, 2024, 2023, 2022]);
  expect(data.blocks.map((b) => b.year)).toEqual(data.years);
});

test("継続中の棒は今日の位置まで伸び、今日の年だけ「今」の位置を持つ", () => {
  const a = block(2026).bars.find((b) => b.ref === "works/a")!;
  expect(a.from).toBe(7);
  expect(a.to).toBeCloseTo(11 + 3 / 31, 5);
  expect(a.ongoing).toBe(true);
  expect(a.toAfter).toBe(false);
  expect(block(2026).now).toBeCloseTo(11 + 3 / 31, 5);
  expect(block(2023).now).toBeUndefined();
});

test("年をまたぐ棒は、前の年から・次の年へ続くことを持つ", () => {
  const b23 = block(2023).bars.find((b) => b.ref === "activities/b")!;
  expect([b23.from, b23.to, b23.fromBefore, b23.toAfter]).toEqual([0, 12, true, true]);
  const b22 = block(2022).bars[0]!;
  expect([b22.fromBefore, b22.toAfter, b22.approximate, b22.group]).toEqual([
    false,
    true,
    true,
    "act",
  ]);
  const b24 = block(2024).bars[0]!;
  expect([b24.to, b24.toAfter]).toEqual([12, false]);
});

test("その年の出来事は、関係する棒の上の印になる（受賞はトロフィー）", () => {
  const a = block(2026).bars.find((b) => b.ref === "works/a")!;
  expect(a.marks).toEqual([{ id: "e1", at: expect.any(Number), award: true }]);
  expect(a.marks[0]!.at).toBeGreaterThan(7);
  expect(a.marks[0]!.at).toBeLessThan(8);
});

test("出来事の一覧は年ごとに新しい順で、分類は 3 つにまとめる", () => {
  expect(block(2026).events.map((e) => [e.key, e.group, e.award])).toEqual([
    ["event:e1", "award", true],
  ]);
  expect(block(2027).events[0]).toMatchObject({ planned: true, group: "act" });
  expect(block(2027).bars).toEqual([]);
  expect(
    ["dev", "output", "org", "other", "career", "award"].map((l) => groupOfLane(l as never)),
  ).toEqual(["work", "work", "act", "act", "act", "award"]);
});

test("賞ではない受賞・発表（展示・発表など）は、分類は受賞・発表のままトロフィーを付けない", () => {
  const show = buildHistory(periods, [{ ...events[0]!, id: "s1", title: "展示", showcase: true }], {
    today: "2026-12-03",
  });
  const y = show.blocks.find((b) => b.year === 2026)!;
  expect(y.events.map((e) => [e.group, e.award])).toEqual([["award", false]]);
  expect(y.bars.find((b) => b.ref === "works/a")!.marks[0]!.award).toBe(false);
});

test("月までの日付は月の中央として並ぶ（同じ月の上旬の出来事より新しい側）", () => {
  const evs: EventInput[] = [
    { ...events[0]!, id: "d", title: "上旬", start: "2026-08-06" },
    { ...events[0]!, id: "m", title: "月だけ", start: "2026-08" },
    { ...events[0]!, id: "l", title: "下旬", start: "2026-08-28" },
  ];
  const y = buildHistory(periods, evs, { today: "2026-12-03" }).blocks.find(
    (b) => b.year === 2026,
  )!;
  expect(y.events.map((e) => e.title)).toEqual(["下旬", "月だけ", "上旬"]);
});

test("年が変わると、継続中の棒は前の年の終わりまで伸び、新しい年の今日までの棒が増える", () => {
  const blocks = buildHistory(periods, events, { today: "2027-01-01" }).blocks;
  const bar = (y: number) =>
    blocks.find((b) => b.year === y)!.bars.find((b) => b.ref === "works/a")!;
  expect(bar(2026)).toMatchObject({ from: 7, to: 12, toAfter: true, ongoing: false });
  expect(bar(2027)).toMatchObject({ from: 0, fromBefore: true, toAfter: false, ongoing: true });
  expect(bar(2027).to).toBeCloseTo(1 / 31, 5);
  expect(blocks.find((b) => b.year === 2027)!.now).toBeCloseTo(1 / 31, 5);
  expect(blocks.find((b) => b.year === 2026)!.now).toBeUndefined();
});
