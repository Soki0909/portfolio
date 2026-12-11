/**
 * 欧文の長い語（4 文字以上）にカタカナが続く境目で分ける（#155）。
 * 「RoboCup@Homeプロジェクト」は文節の区切りが見つからず、行に収まらないと
 * 「プロジェク／ト」のように語の途中で折り返す。境目に折り返してよい位置（wbr）を入れるために使う。
 * ひらがな（助詞など）・漢字の前では分けない。「GitHub Pages／で公開」「Innovator／認定」のように、
 * 語の続きが行頭に来るため（#207）。
 */
export function splitPhrase(s: string): string[] {
  return s.split(/(?<=[A-Za-z0-9@][A-Za-z0-9@.:+-]{3,})(?=[ァ-ヿ])/u);
}

/**
 * 欧文の数語の名前（Award Day、GitHub Pages、Open Challenge）を語の途中で折り返さないよう、
 * 間の空白を詰めない空白（NBSP）にする（#194）。24 文字を超える並びは、行に収まらなくなるため対象外。
 */
export function keepLatinPhrases(s: string): string {
  return (
    s
      // 欧文の直後の「・」で行頭が始まらないよう、語とつなぐ（WORD JOINER）
      .replace(/([A-Za-z0-9])・/g, "$1\u2060・")
      // 「全26チーム」「約50人」のような数の前の 1 字を、数と離さない
      .replace(/(^|[^一-鿿])([全約計各第])(?=\d)/gu, "$1$2\u2060")
      // 「知人5人」「情報技術検定1級」：数と、その前の語を離さない。「2027年4月」の年と月も（#207）
      .replace(/([一-鿿ァ-ヺ])(?=\d+(?:[人名件種回級位個本枚台月日]|講座|チーム))/gu, "$1\u2060")
      .replace(/(\d年)(?=\d+月)/gu, "$1\u2060")
      // 「8月1〜3日」：範囲の「〜」と後ろの数を離さない
      .replace(/〜(?=\d)/gu, "〜\u2060")
      // 「株式会社PLAY賞」「ウイングアーク１ｓｔ株式会社」：会社の種類と名前を離さない（#207）
      .replace(/(株式会社|合同会社)(?=[A-Za-z0-9Ａ-Ｚａ-ｚ０-９ァ-ヺ])/gu, "$1\u2060")
      .replace(/([A-Za-z0-9Ａ-Ｚａ-ｚ０-９ァ-ヺ])(?=株式会社|合同会社)/gu, "$1\u2060")
      // 「ウイングアーク１ｓｔ」：カタカナと全角の英数字の名前を離さない
      .replace(/([ァ-ヺ])(?=[Ａ-Ｚａ-ｚ０-９])/gu, "$1\u2060")
      // 欧文の数語の名前は空白で折り返さない。ただし 12 字を超える並びは、狭い画面で行より長くなり
      // 語の途中で折れるので、数・3 字以下の短い語（「2025」「Day」）の前後だけをつなぐ（#268）
      .replace(/[A-Za-z][A-Za-z0-9@.:+&'-]*(?: [A-Za-z0-9@.:+&'-]+)+/g, (m) => {
        if (m.length <= 12) return m.replaceAll(" ", "\u00a0");
        // 文のような長い欧文（24 字超）はそのまま
        if (m.length > 24) return m;
        const w = m.split(" ");
        // 数は前の語に、3 字以下の語は前後の語につなぐ（「JPHACKS 2025」「Award Day」）
        const glue = (x: string) => /^\d+$/.test(x) || x.length <= 3;
        const short = (x: string) => x.length <= 3 && !/^\d+$/.test(x);
        return w.reduce((acc, x, i) =>
          i === 0 ? x : acc + (glue(x) || short(w[i - 1]!) ? "\u00a0" : " ") + x,
        );
      })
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
    // 欧文と和文の境目の折り返し（splitPhrase）は、ビルドの文節の区切り（integrations/budoux.ts）が
    // 長い文節にだけ入れる（#268）。ここで入れると「Android／アプリ」のように短い語の中でも折れる
    tokens.push({ text: seg, nowrap: false, breakBefore: false });
  }
  return tokens;
}
