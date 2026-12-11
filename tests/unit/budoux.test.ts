import { describe, expect, it } from "vitest";
import { addPhraseBreaks } from "../../integrations/budoux";

const run = (body: string) => {
  const { html } = addPhraseBreaks(`<!DOCTYPE html><html><head></head><body>${body}</body></html>`);
  return html.replace(/^.*<body>|<\/body>.*$/gs, "");
};

describe("文節の区切り（#268）", () => {
  it("文節の境目に <wbr> を入れ、語の途中には入れない", () => {
    const out = run("<p>学内インターンシップ合同説明会ではポスター制作や説明を担当しました。</p>");
    expect(out).toContain("<wbr>");
    expect(out).not.toMatch(/イ<wbr>ン|説明<wbr>す/);
  });

  it("コード・図・読み上げ専用の文字には入れない", () => {
    const out = run(
      '<code>学内インターンシップ合同説明会</code><svg><text>学内インターンシップ合同説明会</text></svg><span class="visually-hidden">学内インターンシップ合同説明会では</span>',
    );
    expect(out).not.toContain("<wbr>");
  });

  it("閉じ括弧と助詞、「／」の前、欧文のハイフンを離さない", () => {
    expect(run("<p>（数学・工業・情報）を取得見込み</p>")).toContain("）⁠を");
    expect(run("<p>全26チームが最終発表／協賛10社</p>")).toContain("発表⁠／");
    expect(run("<p>EfficientSAM-Tiでマスクを生成</p>")).toContain("-⁠Ti");
  });

  it("期間の「〜」のあとで折り返せる。「2〜4人」はつなぐ", () => {
    expect(run('<p><span class="d">01末〜02.01</span></p>')).toContain("〜<wbr>02.01");
    const few = run("<p>2〜4人で遊べる</p>");
    expect(few).toContain("2〜⁠4");
    expect(few).not.toContain("〜<wbr>");
  });

  it("最後の行が 1〜2 字だけにならないよう、終わりの区切りを外す", () => {
    expect(run("<p>2025年工大祭の屋台で3日間使用</p>")).not.toMatch(/<wbr>使用/);
    expect(run("<p>大学内のイベント企画・運営。</p>")).toContain(
      '<span class="phrase-keep">・運営。</span>',
    );
  });

  it("詰めない空白・WORD JOINER の隣には入れない", () => {
    const out = run("<p>JPHACKS&#160;2026 審査委員特別賞</p>");
    expect(out).not.toMatch(/(&#160;| )<wbr>|<wbr>(&#160;| )/);
  });

  it("インラインのスクリプトは変えない", () => {
    const script = "<script>document.documentElement.dataset.x = '学内インターンシップ';</script>";
    expect(run(script)).toContain(script);
  });
});
