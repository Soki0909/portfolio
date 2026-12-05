/**
 * 相棒（components/Companion.astro・scripts/companion.ts）の性格・台詞・持ち物。
 *
 * 性格：好奇心が強くて、少しせっかちな、ていねい語の小さな案内役。高い所から落ちても平気なふりをする。
 * 台詞は装飾（aria-hidden）。いる場所の見方・使い方を補う。
 * 掲載内容の事実（数値・役割・受賞など）は言わない（作らない）。
 */
import type { BuddyItem } from "../components/Buddy.astro";

export interface Spot {
  /** 場所の目印（CSS セレクター）。複数に当たるときは、それぞれが場所になる */
  at: string;
  /** そこに置いてある物（相棒が通りかかると拾い、持っていた物を置いていく） */
  item?: BuddyItem;
  /** そこに着いたときの一言（その場所を見ているあいだに一度だけ） */
  say?: string[];
}

export interface PageLines {
  /** ページの持ち物（直接開いたときに持っている。ほかのページから来たときは itemAt に置いてある） */
  item: BuddyItem;
  /** ページの持ち物を置いておく所（既定はページ見出し） */
  itemAt?: string;
  /** ページに着いたときの一言 */
  arrive: string[];
  /** 場所ごとの持ち物と一言 */
  spots?: Spot[];
}

/** 作品・活動の詳細ページで共通の場所 */
const detailSpots: Spot[] = [
  { at: ".actions", say: ["ここから、実物を見に行けます"] },
  { at: "#videos", say: ["動画は、このページで再生できます"] },
  { at: "#gallery", say: ["画像を押すと、大きく見られます"] },
  { at: "#timeline", say: ["始まりから今までの流れです"] },
  { at: "#related", say: ["つながりのあるものを集めました"] },
  { at: "#others", say: ["ほかにも、見ていきますか"] },
];

/** パスの先頭一致で選ぶ（上から順に調べる） */
export const pageLines: [prefix: string, lines: PageLines][] = [
  [
    "/home",
    {
      item: "glasses",
      itemAt: "#name",
      arrive: ["ようこそ。案内します", "一緒に見ていきましょう"],
      spots: [
        { at: "#name", say: ["詳しいプロフィールは About に"] },
        { at: ".elsewhere", say: ["外部のアカウントにも行けます"] },
        {
          at: "#highlights",
          item: "cup",
          say: ["作品名から、その作品へ飛べます", "ぜんぶの一覧は About にあります"],
        },
        { at: "#featured", item: "box", say: ["カードを押すと、詳しい話へ"] },
        { at: "#activities", item: "flag", say: ["作品とは別に、活動もまとめています"] },
        { at: "#recent", item: "clock", say: ["時系列で見るなら History へ"] },
        { at: "#articles", item: "paper", say: ["記事は、外部のサイトで開きます"] },
      ],
    },
  ],
  ["/works/", { item: "box", arrive: ["詳しく見ていきましょう"], spots: detailSpots }],
  [
    "/works",
    {
      item: "box",
      arrive: ["作品の一覧です", "気になるものから、どうぞ"],
      spots: [
        { at: "#featured", say: ["まずは代表作品から"] },
        { at: "#team", say: ["何人かで作ったものです"] },
        { at: "#solo", say: ["ひとりで作ったものです"] },
        { at: "#creative", say: ["こちらは動画と、数理の探索"] },
        { at: "#class", say: ["授業で作ったものです"] },
      ],
    },
  ],
  ["/activities/", { item: "flag", arrive: ["活動の中身を見ていきましょう"], spots: detailSpots }],
  [
    "/activities",
    {
      item: "flag",
      arrive: ["作品づくりの外の活動です"],
      spots: [
        { at: "#event", say: ["イベントの企画と運営です"] },
        { at: "#project", say: ["学生プロジェクトと、スタッフの活動"] },
        { at: "#other", say: ["ほかの活動も少し"] },
      ],
    },
  ],
  [
    "/about",
    {
      item: "glasses",
      arrive: ["この人のこと、紹介します"],
      spots: [
        { at: ".toc", say: ["目次から、見たい所へ飛べます"] },
        { at: "#approach", item: "question", say: ["作るときの考え方です"] },
        { at: "#awards", item: "cup", say: ["作品名から、その作品へ飛べます"] },
        { at: "#skills", item: "box", say: ["技術ごとに、使った作品が並んでいます"] },
        { at: "#education", item: "paper", say: ["これまでの学校です"] },
        { at: "#academics", item: "clock", say: ["学びと資格のまとめです"] },
        { at: "#likes", say: ["ここは、ひと休み"] },
        { at: "#links", item: "flag", say: ["外部のアカウントは、ここから"] },
      ],
    },
  ],
  [
    "/articles",
    {
      item: "paper",
      arrive: ["記事と発表の一覧です"],
      spots: [{ at: ".section", say: ["タイトルを押すと、外部のサイトで開きます"] }],
    },
  ],
  [
    "/history",
    {
      item: "clock",
      arrive: ["作品と活動を、時間の順に並べました"],
      spots: [
        { at: ".toolbar", say: ["分類と期間で、絞り込めます"] },
        { at: ".chart", say: ["棒の長さが、続いた期間です", "名前を押すと、その中身へ"] },
        { at: ".events", say: ["その年の出来事です"] },
      ],
    },
  ],
  [
    "/",
    {
      item: "question",
      itemAt: "[data-logo-wrap]",
      arrive: ["いらっしゃい"],
      spots: [{ at: "[data-entrance-link]", say: ["Open から入れます", "Enter キーでも入れます"] }],
    },
  ],
];

/** 404 など、どれにも当たらないページ */
const fallback: PageLines = {
  item: "question",
  arrive: ["ここには何もないみたい", "上のメニューから戻れます"],
};

export function linesFor(path: string): PageLines {
  // ビルド時のパスは /index.html、/home.html のこともある
  const p = path.replace(/(index)?\.html$/, "").replace(/\/$/, "") || "/";
  if (p === "/") return pageLines.find(([k]) => k === "/")![1];
  const hit = ([k]: [string, PageLines]) =>
    k.endsWith("/") ? p.startsWith(k) && p.length > k.length : p === k || p.startsWith(`${k}/`);
  return pageLines.find((e) => e[0] !== "/" && hit(e))?.[1] ?? fallback;
}

/** 出来事ごとの一言（どこでも使う） */
export const eventLines = {
  /** 高い所から落ちた */
  bigFall: ["……平気です", "着地、成功", "いてて"],
  /** とても高い所から落ちた */
  hugeFall: ["目が回る〜", "いまの、見ました？"],
  /** 置いていかれて、追いかけてきた */
  catchUp: ["待って〜", "置いていかないで"],
  /** 跳び板で上がってきた */
  spring: ["びよーん", "よいしょっ"],
  /** 立つ所がなくて足場を作った */
  makeRest: ["足場、作っちゃった"],
  /** 跳んだ（ときどき） */
  jump: ["えいっ", "とう"],
  /** 文字に重なっていたので退いた */
  flee: ["おっと、じゃまでした", "失礼しました"],
  /** 物を拾った */
  pick: ["交換です", "これ、借ります", "拾いました"],
  /** 掴まれた */
  grab: ["わっ", "どこへ？", "はなして〜"],
  /** 投げられた・落とされた */
  drop: ["おっとと", "もどります"],
  /** ページの終わり */
  end: ["最後まで、ありがとう", "ここでおしまい"],
  /** 押された */
  poke: ["なに？", "くすぐったい", "はい、ここにいます", "掴んで運べます"],
  /** しばらく落ち着いている */
  idle: ["ふむふむ", "ゆっくりどうぞ"],
  /** 眠くなった */
  sleep: ["ふぁ……"],
  /** 入口：画面が反転した・戻った */
  invert: ["反転しました。もう一度押すと戻ります", "白黒が入れ替わりました"],
  revert: ["もとに戻りました"],
};
