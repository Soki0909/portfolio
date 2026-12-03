import { describe, expect, test } from "vitest";
import {
  formatPartialDate,
  formatRange,
  parsePartialDate,
  toMonthPosition,
} from "../../src/lib/dates";

describe("parsePartialDate", () => {
  test("精度を判定する", () => {
    expect(parsePartialDate("2026").precision).toBe("year");
    expect(parsePartialDate("2026-08").precision).toBe("month");
    expect(parsePartialDate("2026-08-22")).toEqual({
      year: 2026,
      month: 8,
      day: 22,
      precision: "day",
    });
  });
  test("不正な形式は例外", () => {
    expect(() => parsePartialDate("2026/08")).toThrow();
  });
});

describe("formatRange", () => {
  test("単一の日付", () => {
    expect(formatPartialDate("2026-08-22")).toBe("2026.08.22");
    expect(formatRange("2026-11")).toBe("2026.11");
  });
  test("同じ月の範囲は月まで省く", () => {
    expect(formatRange("2026-10-16", "2026-10-18")).toBe("2026.10.16〜18");
  });
  test("同じ年の範囲は年を省く", () => {
    expect(formatRange("2026-05-18", "2026-06-09")).toBe("2026.05.18〜06.09");
  });
  test("年をまたぐ範囲", () => {
    expect(formatRange("2020-04", "2023-03")).toBe("2020.04〜2023.03");
  });
  test("継続中", () => {
    expect(formatRange("2026-08", null)).toBe("2026.08〜");
  });
});

describe("toMonthPosition", () => {
  test("単位の始まりと終わり", () => {
    expect(toMonthPosition("2026", "start")).toBe(2026 * 12);
    expect(toMonthPosition("2026", "end")).toBe(2027 * 12);
    expect(toMonthPosition("2026-08", "start")).toBe(2026 * 12 + 7);
    expect(toMonthPosition("2026-08", "end")).toBe(2026 * 12 + 8);
  });
  test("日付は月内の割合", () => {
    expect(toMonthPosition("2026-02-01", "start")).toBe(2026 * 12 + 1);
    expect(toMonthPosition("2026-02-28", "end")).toBe(2026 * 12 + 2);
  });
});
