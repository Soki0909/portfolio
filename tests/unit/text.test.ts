import { describe, expect, it } from "vitest";
import { keepLatinPhrases, phraseTokens, splitPhrase } from "../../src/lib/text";

describe("splitPhrase", () => {
  it("欧文の長い語とカタカナの境目で分ける", () => {
    expect(splitPhrase("夢考房 RoboCup@Homeプロジェクト")).toEqual([
      "夢考房 RoboCup@Home",
      "プロジェクト",
    ]);
  });
  it("漢字の前では分けない（#207）", () => {
    expect(splitPhrase("JPHACKS Innovator認定")).toEqual(["JPHACKS Innovator認定"]);
  });
  it("助詞（ひらがな）の前では分けない（#207）", () => {
    expect(splitPhrase("ReactとGitHub Pagesで公開。")).toEqual(["ReactとGitHub Pagesで公開。"]);
    expect(splitPhrase("Re:CooplayのREADMEを作り直す")).toEqual(["Re:CooplayのREADMEを作り直す"]);
  });
  it("短い欧文や和文だけの文字列は分けない", () => {
    expect(splitPhrase("4DX@HOME")).toEqual(["4DX@HOME"]);
    expect(splitPhrase("AI体験教室")).toEqual(["AI体験教室"]);
    expect(splitPhrase("横川AI（劇中システム）")).toEqual(["横川AI（劇中システム）"]);
  });
});

describe("phraseTokens", () => {
  it("欧文の数語の名前は、数と短い語の前後で折り返さない", () => {
    const text = phraseTokens("JPHACKS 2025 Award Day 審査委員特別賞")
      .map((t) => t.text)
      .join("");
    expect(text).toBe("JPHACKS 2025 Award Day 審査委員特別賞");
  });
  it("短い括弧書きはひとまとまりにする", () => {
    expect(phraseTokens("全9公演（10月16〜18日）")).toEqual([
      { text: "全⁠9公演", nowrap: false, breakBefore: false },
      { text: "（10月16〜⁠18日）", nowrap: true, breakBefore: false },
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
      "Audience Award\u2060・Award\u00a0Day\u00a0Finalist",
    );
  });
});

describe("数の前の 1 字", () => {
  it("「全26チーム」の「全」を数と離さない", () => {
    expect(keepLatinPhrases("全26チームが最終発表")).toBe("全\u206026チームが最終発表");
    expect(keepLatinPhrases("安全26")).toBe("安全26");
  });
});

describe("数と単位、会社の種類（#207）", () => {
  const J = "⁠";
  it("数と、その前の語・年と月を離さない", () => {
    expect(keepLatinPhrases("知人5人が導入")).toBe(`知人${J}5人が導入`);
    expect(keepLatinPhrases("情報技術検定1級")).toBe(`情報技術検定${J}1級`);
    expect(keepLatinPhrases("2027年4月から")).toBe(`2027年${J}4月から`);
    expect(keepLatinPhrases("8月1〜3日")).toBe(`8月1〜${J}3日`);
  });
  it("株式会社・合同会社と名前を離さない", () => {
    expect(keepLatinPhrases("合同会社DMM.com賞")).toBe(`合同会社${J}DMM.com賞`);
    expect(keepLatinPhrases("ウイングアーク１ｓｔ株式会社")).toBe(
      `ウイングアーク${J}１ｓｔ${J}株式会社`,
    );
  });
});

describe("欧文の並びのつなぎ方（#268）", () => {
  it("12 字を超える並びは、数と短い語の前後だけをつなぐ", () => {
    expect(keepLatinPhrases("JPHACKS 2025 Award Day 審査委員特別賞")).toBe(
      "JPHACKS 2025 Award Day 審査委員特別賞",
    );
    expect(keepLatinPhrases("Open Challenge 2位")).toBe("Open Challenge 2位");
    expect(keepLatinPhrases("JPHACKS 2026")).toBe("JPHACKS 2026");
  });
});
