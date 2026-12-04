import { expect, test } from "vitest";
import {
  buildHistory,
  type EventInput,
  type GraphRow,
  type PeriodInput,
} from "../../src/lib/history";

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

const data = buildHistory(periods, events, { today: "2026-12-03" });
const rows = data.graph.rows;
const label = (r: GraphRow) =>
  r.type === "entry" ? r.entry.key : r.type === "year" ? `year:${r.year}` : r.type;

test("年表は新しい順で、年の一覧を持つ", () => {
  expect(data.entries.map((e) => e.key)).toEqual([
    "event:e2",
    "event:e1",
    "period:works/a",
    "period:activities/b",
  ]);
  expect(data.years).toEqual([2027, 2026, 2022]);
});

test("行：年の見出し、現在、項目の順に並び、空いた月は空白に詰める", () => {
  expect(rows.map(label)).toEqual([
    "year:2027",
    "event:e2",
    "gap",
    "year:2026",
    "now",
    "gap",
    "event:e1",
    "period:works/a",
    "gap",
    "year:2022",
    "period:activities/b",
  ]);
  // 2026年11月〜8月の間（9〜11月の 3 か月）
  const gap = rows[5]!;
  expect(gap.type === "gap" && gap.months).toBe(3);
  // 2026年8月から2023年1月の手前まで（2023〜2026年7月の 43 か月。年の見出しのない年も含む）
  const long = rows[8]!;
  expect(long.type === "gap" && long.months).toBe(43);
});

test("期間はレール（列 1 以上）になり、出来事はそのレールの上に置く", () => {
  expect(data.graph.columns).toBe(2);
  const a = rows.find((r) => r.type === "entry" && r.entry.key === "period:works/a")!;
  const e1 = rows.find((r) => r.type === "entry" && r.entry.key === "event:e1")!;
  const e2 = rows.find((r) => r.type === "entry" && r.entry.key === "event:e2")!;
  expect(a.type === "entry" && a.col).toBe(1);
  expect(e1.type === "entry" && [e1.col, e1.glyph]).toEqual([1, "award"]);
  // 作品・活動に結び付かない出来事は軸（列 0）
  expect(e2.type === "entry" && [e2.col, e2.glyph]).toEqual([0, "planned"]);
  expect(a.type === "entry" && a.awards).toBe(1);
});

test("継続中のレールは開始の行から「現在」の行まで通り、上端は矢印", () => {
  const segsOf = (ref: string) =>
    rows.map((r) => r.segments.find((s) => s.ref === ref)).map((s) => s && s);
  const a = segsOf("works/a");
  const iNow = rows.findIndex((r) => r.type === "now");
  const iStart = rows.findIndex((r) => r.type === "entry" && r.entry.key === "period:works/a");
  rows.forEach((_, i) => expect(Boolean(a[i])).toBe(i >= iNow && i <= iStart));
  expect(a[iNow]!.arrow).toBe(true);
  expect(a[iStart]!.start).toBe(true);
  // 2027 年の行・見出しには伸びない
  expect(a[0]).toBeUndefined();
});

test("終わった期間のレールは終わりで止まり、上端に横棒", () => {
  const segs = rows.map((r) => r.segments.find((s) => s.ref === "activities/b"));
  const iStart = rows.findIndex((r) => r.type === "entry" && r.entry.key === "period:activities/b");
  // 2022〜2024 年：2022 年の見出しまでは通らない（見出しの位置は 2022 年末）。開始の行だけ
  expect(segs[iStart]!.start).toBe(true);
  expect(segs[iStart]!.approximate).toBe(true);
  expect(segs.filter(Boolean).length).toBeGreaterThan(1);
  const top = segs.findIndex(Boolean);
  expect(segs[top]!.cap).toBe(true);
  expect(segs[top]!.arrow).toBe(false);
});

test("1 か月以内の期間はレールを引かず、軸の上の点にする", () => {
  const short = buildHistory(
    [{ ...periods[0]!, ref: "works/s", start: "2026-03", end: "2026-03" }],
    [],
    { today: "2026-12-31" },
  );
  expect(short.graph.columns).toBe(1);
  const r = short.graph.rows.find((x) => x.type === "entry")!;
  expect(r.type === "entry" && r.col).toBe(0);
});

test("並行する期間は別の列、終わった列は後の期間で使い回す", () => {
  const p = (ref: string, start: string, end: string | null): PeriodInput => ({
    ...periods[0]!,
    ref,
    start,
    end,
  });
  const g = buildHistory(
    [
      p("works/x", "2024-01", "2024-06"),
      p("works/y", "2024-03", null),
      p("works/z", "2024-08", null),
    ],
    [],
    { today: "2026-12-31" },
  );
  const col = (ref: string) => {
    const r = g.graph.rows.find((x) => x.type === "entry" && x.entry.ref === ref)!;
    return r.type === "entry" ? r.col : -1;
  };
  expect([col("works/x"), col("works/y"), col("works/z")]).toEqual([1, 2, 1]);
  expect(g.graph.columns).toBe(3);
});

test("保守・運用に移ってからの区間を印す", () => {
  const m = buildHistory([{ ...periods[0]!, start: "2025-10", maintenanceFrom: "2026-03" }], [], {
    today: "2026-12-31",
  });
  const segs = m.graph.rows.flatMap((r) => r.segments);
  expect(segs.some((s) => s.maintenance)).toBe(true);
  expect(segs.some((s) => !s.maintenance)).toBe(true);
});
