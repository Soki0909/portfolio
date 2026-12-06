import { describe, expect, it } from "vitest";
import { splitPhrase } from "../../src/lib/text";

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
