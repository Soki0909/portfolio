/**
 * 文字だけで読める README-text.md を、README.md の本文と図のデータから組む。
 * - 本文は README.md のものをそのまま使い、図の印の間だけを、図の text（Markdown）に置き換える
 * - 図に描いた文字が 1 つでも抜けていたら失敗する（build.mjs が書き出した SVG の <text> と比べる）
 */
const REGION = /<!-- github-readme-svg:([\w-]+) -->[\s\S]*?<!-- \/github-readme-svg -->/g;
const NOTE =
  "[README.md](README.md) を、文字だけで読めるようにした版です。図と画面は、中の文字と説明に置き換えています。";

/** GitHub が見出しに付けるアンカー */
export const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
    .replace(/\s/g, "-");

export function textEdition(readme, figures) {
  const out = readme
    .replace(REGION, (_, name) => {
      const { text } = figures[name];
      if (text === undefined) throw new Error(`図に README-text.md の文がない：${name}`);
      return text;
    })
    .replace(
      /<h([13])>\n(?:<a id="[^"]*"><\/a>\n)?([\s\S]*?)\n<\/h\1>/g,
      (_, level, words) => `${level === "1" ? "#" : "##"} ${words}`,
    )
    .replace(/^<\/?p>$/gm, "")
    .replace(/^(# .*)$/m, (h) => `${h}\n\n${NOTE}`);
  const rest = out.match(/<[a-z!/][^>]*>|!\[/i);
  if (rest) throw new Error(`README-text.md に HTML か画像が残っている：${rest[0]}`);
  return out;
}

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const plain = (s) => s.replace(/[\s*`]/g, "").toLowerCase();

/** 図に描いた文字のうち、README-text.md にないもの。キャラクターの ♪ などの印は数えない */
export function missingWords(text, figures, files) {
  const all = plain(text);
  const missing = new Set();
  for (const [file, svg] of files) {
    const name = file.replace(/(-(narrow|phone|compact|mid))?-(light|dark)\.svg$/, "");
    if (!svg || !figures[name] || figures[name].text === "") continue;
    for (const [, attrs, words] of svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g))
      if (!attrs.includes("b-emote") && !all.includes(plain(unescape(words))))
        missing.add(`${name}「${unescape(words)}」`);
  }
  return [...missing];
}
