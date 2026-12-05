/**
 * 相棒（components/Companion.astro・scripts/companion.ts）の性格・台詞・持ち物。
 *
 * 性格：好奇心が強くて、少しせっかち。高い所から落ちても平気なふりをする、ていねい語の小さな案内役。
 * 台詞は装飾（aria-hidden）。掲載内容の事実（数値・役割・受賞など）は言わず、反応と案内にとどめる。
 */
import type { BuddyItem } from "../components/Buddy.astro";

export interface SpotLines {
  /** そこで持つ物（省略時はページの持ち物） */
  item?: BuddyItem;
  /** そこに着いたときの一言（ページを見ているあいだに一度だけ） */
  say?: string[];
}

export interface PageLines {
  /** ページの持ち物 */
  item: BuddyItem;
  /** ページに着いたときの一言 */
  arrive: string[];
  /** 区切り（section の aria-labelledby）ごとの持ち物と一言 */
  spots?: Record<string, SpotLines>;
}

/** パスの先頭一致で選ぶ（上から順に調べる） */
export const pageLines: [prefix: string, lines: PageLines][] = [
  [
    "/home",
    {
      item: "cup",
      arrive: ["ようこそ。案内します", "おかえりなさい"],
      spots: {
        name: { item: "glasses", say: ["メガネ、おそろいです"] },
        highlights: { item: "cup", say: ["トロフィー、ぴかぴか"] },
        featured: { item: "box", say: ["作ったもの、見ていって"] },
        activities: { item: "flag", say: ["旗を持ってきました"] },
        recent: { item: "clock", say: ["ついこのあいだの話"] },
        articles: { item: "paper", say: ["読みものもあります"] },
      },
    },
  ],
  ["/works/", { item: "box", arrive: ["近くで見てみよう", "どれどれ"] }],
  ["/works", { item: "box", arrive: ["作品の棚です", "どれから見ますか"] }],
  ["/activities/", { item: "flag", arrive: ["現場の話です", "ここも見てほしい"] }],
  ["/activities", { item: "flag", arrive: ["旗を立てに来ました"] }],
  [
    "/about",
    {
      item: "glasses",
      arrive: ["この人のこと、知りたい？"],
      spots: {
        profile: { item: "glasses", say: ["メガネ、おそろいです"] },
        approach: { item: "question", say: ["ここ、大事なところ"] },
        awards: { item: "cup", say: ["表彰台の気分"] },
        skills: { item: "box", say: ["道具箱です"] },
        education: { item: "paper", say: ["これまでの道のり"] },
        academics: { item: "paper", say: ["勉強の記録"] },
        likes: { item: "question", say: ["好きなもの、気になる"] },
        links: { item: "flag", say: ["またね、の前に"] },
      },
    },
  ],
  ["/articles", { item: "paper", arrive: ["読みもの係です"] }],
  ["/history", { item: "clock", arrive: ["時間の旅へ", "むかしの話もどうぞ"] }],
  ["/", { item: "question", arrive: ["ここ、どこ……？"] }],
];

export function linesFor(path: string): PageLines {
  return (pageLines.find(([p]) => path.startsWith(p)) ?? pageLines[pageLines.length - 1]!)[1];
}

/** 出来事ごとの一言（どこでも使う） */
export const eventLines = {
  /** 高い所から落ちた */
  bigFall: ["……平気です", "着地、成功", "いてて"],
  /** とても高い所から落ちた */
  hugeFall: ["目が回る〜", "いまの、見ました？"],
  /** 置いていかれて、上から追いかけてきた */
  catchUp: ["待って〜", "置いていかないで"],
  /** 下からリフトで上がってきた */
  lift: ["リフト、作りました", "よいしょ"],
  /** 立つ所がなくて足場を作った */
  makeRest: ["足場、作っちゃった"],
  /** 跳んだ（ときどき） */
  jump: ["えいっ", "とう"],
  /** ページの終わり */
  end: ["最後まで、ありがとう", "ここでおしまい"],
  /** 押された */
  poke: ["なに？", "くすぐったい", "はい、ここにいます", "押しても何も出ませんよ"],
  /** しばらく落ち着いている */
  idle: ["ふむふむ", "ゆっくりどうぞ"],
};
