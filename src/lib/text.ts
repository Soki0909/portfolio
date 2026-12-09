/**
 * 欧文の長い語（4 文字以上）に和文が続く境目で分ける（#155）。
 * 「RoboCup@Homeプロジェクト」は文節の区切りが見つからず、行に収まらないと
 * 「プロジェク／ト」のように語の途中で折り返す。境目に折り返してよい位置（wbr）を入れるために使う。
 */
export function splitPhrase(s: string): string[] {
  return s.split(/(?<=[A-Za-z0-9@][A-Za-z0-9@.:+-]{3,})(?=[ぁ-ヿ一-鿿])/u);
}

/**
 * 欧文の数語の名前（Award Day、GitHub Pages、Open Challenge）を語の途中で折り返さないよう、
 * 間の空白を詰めない空白（NBSP）にする（#194）。24 文字を超える並びは、行に収まらなくなるため対象外。
 */
export function keepLatinPhrases(s: string): string {
  return (
    s
      // 欧文の直後の「・」で行頭が始まらないよう、語とつなぐ（WORD JOINER）
      .replace(/([A-Za-z0-9])・/g, "$1⁠・")
      // 「全26チーム」「約50人」のような数の前の 1 字を、数と離さない
      .replace(/(^|[^一-鿿])([全約計各第])(?=\d)/gu, "$1$2⁠")
      .replace(/[A-Za-z][A-Za-z0-9@.:+&'-]*(?: [A-Za-z0-9@.:+&'-]+)+/g, (m) =>
        m.length <= 24 ? m.replaceAll(" ", " ") : m,
      )
  );
}

export interface PhraseToken {
  text: string;
  /** 括弧の短い補足（「（10月16〜18日）」）は途中で折り返さない */
  nowrap: boolean;
  /** 前の部分との境目で折り返してよい（splitPhrase） */
  breakBefore: boolean;
}

/** Phrase で組む部分に分ける：短い括弧書きのまとまりと、欧文と和文の境目（#155・#194） */
export function phraseTokens(s: string): PhraseToken[] {
  const tokens: PhraseToken[] = [];
  for (const seg of keepLatinPhrases(s).split(/(（[^（）]{1,12}）)/u)) {
    if (!seg) continue;
    if (/^（[^（）]{1,12}）$/u.test(seg)) {
      tokens.push({ text: seg, nowrap: true, breakBefore: false });
      continue;
    }
    splitPhrase(seg).forEach((text, i) => tokens.push({ text, nowrap: false, breakBefore: i > 0 }));
  }
  return tokens;
}
