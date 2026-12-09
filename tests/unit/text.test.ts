import { describe, expect, it } from "vitest";
import { keepLatinPhrases, phraseTokens, splitPhrase } from "../../src/lib/text";

describe("splitPhrase", () => {
  it("欧文の長い語と和文の境目で分ける", () => {
    expect(splitPhrase("夢考房 RoboCup@Homeプロジェクト")).toEqual([
      "夢考房 RoboCup@Home",
      "プロジェクト",
    ]);
    expect(splitPhrase("Re:CooplayのREADMEを作り直す")).toEqual([
      "Re:Cooplay",
      "のREADME",
      "を作り直す",
    ]);
  });
  it("短い欧文や和文だけの文字列は分けない", () => {
    expect(splitPhrase("4DX@HOME")).toEqual(["4DX@HOME"]);
    expect(splitPhrase("AI体験教室")).toEqual(["AI体験教室"]);
    expect(splitPhrase("横川AI（劇中システム）")).toEqual(["横川AI（劇中システム）"]);
  });
});

describe("phraseTokens", () => {
  it("欧文の数語の名前は空白で折り返さない", () => {
    const text = phraseTokens("JPHACKS 2025 Award Day 審査委員特別賞")
      .map((t) => t.text)
      .join("");
    expect(text).toBe("JPHACKS 2025 Award Day 審査委員特別賞");
  });
  it("短い括弧書きはひとまとまりにする", () => {
    expect(phraseTokens("全9公演（10月16〜18日）")).toEqual([
      { text: "全⁠9公演", nowrap: false, breakBefore: false },
      { text: "（10月16〜18日）", nowrap: true, breakBefore: false },
    ]);
  });
  it("長い欧文の並びはそのまま", () => {
    const s = "This is a long English sentence for testing";
    expect(
      phraseTokens(s)
        .map((t) => t.text)
        .join(""),
    ).toBe(s);
  });
});

describe("keepLatinPhrases", () => {
  it("欧文の直後の「・」を語とつなぐ", () => {
    expect(keepLatinPhrases("Audience Award・Award Day Finalist")).toBe(
      "Audience\u00a0Award\u2060・Award\u00a0Day\u00a0Finalist",
    );
  });
});

describe("数の前の 1 字", () => {
  it("「全26チーム」の「全」を数と離さない", () => {
    expect(keepLatinPhrases("全26チームが最終発表")).toBe("全\u206026チームが最終発表");
    expect(keepLatinPhrases("安全26")).toBe("安全26");
  });
});
