import { describe, expect, it } from "vitest";
import { displayChars } from "../../integrations/heading-font";

const collect = (html: string) => {
  const chars = new Set<string>();
  const visible = displayChars(html, chars);
  return { chars: [...chars].join(""), visible };
};

describe("見出しのフォントに入れる文字", () => {
  it("見出しの和文を、入れ子のタグや文字参照を含めて集める（欧文は除く）", () => {
    const r = collect('<h2 id="a"><span>作品</span> &amp; 活動&#12290;Works</h2><p>本文の字</p>');
    expect(r.chars).toBe("作品活動。");
    expect(r.visible).toBe(true);
  });

  it("見出しの中の SVG と、画像のない作品の組版も扱う", () => {
    const r = collect('<h3>受賞<svg><title>飾</title></svg></h3><span class="initial">劇中</span>');
    expect(r.chars).toBe("受賞劇中");
  });

  it("読み上げ用に隠した見出しだけなら、文字は入れるが先読みしない", () => {
    const r = collect('<h1 class="visually-hidden">久米</h1><h2>Open</h2>');
    expect(r.chars).toBe("久米");
    expect(r.visible).toBe(false);
  });
});
