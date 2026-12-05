/**
 * 相棒（components/Companion.astro・scripts/companion.ts）の性格・台詞・持ち物。
 *
 * 性格：好奇心が強くて、少しせっかちな、気さくな案内役。高い所から落ちても平気なふりをする。
 * 口調は友だちに話すような常体（「〜だよ」「〜してみて」）。案内する立場で、見方・使い方を補う。
 * 台詞は装飾（aria-hidden）。掲載内容の事実（数値・役割・受賞など）は言わない（作らない）。
 */
import type { BuddyItem } from "../components/Buddy.astro";

export interface Spot {
  /** 場所の目印（CSS セレクター）。複数に当たるときは、それぞれが場所になる */
  at: string;
  /** そこに置いてある物（相棒が通りかかると拾い、持っていた物を置いていく） */
  item?: BuddyItem;
  /** そこに着いたときの一言（その場所を見ているあいだに一度だけ）。見方・使い方の補足 */
  say?: string[];
  /** 押されたときの一言：ここが何の場所か */
  about?: string[];
}

export interface PageLines {
  /** ページの持ち物（直接開いたときに持っている。ほかのページから来たときは itemAt に置いてある） */
  item: BuddyItem;
  /** ページの持ち物を置いておく所（既定はページ見出し） */
  itemAt?: string;
  /** ページに着いたときの一言 */
  arrive: string[];
  /** 押されたときの一言：このページが何か（場所に当たらないとき） */
  about?: string[];
  /** 場所ごとの持ち物と一言 */
  spots?: Spot[];
}

/** 作品・活動の詳細ページで共通の場所 */
const detailSpots: Spot[] = [
  {
    at: ".actions",
    say: ["ここから実物を見に行けるよ"],
    about: ["動画やリポジトリへの入り口だよ"],
  },
  { at: '[id="作品について"]', about: ["どんなものか、ここで分かるよ"] },
  { at: '[id="担当したこと"]', about: ["この人がやったことは、ここ"] },
  {
    at: "#videos",
    say: ["動画はこのまま再生できるよ"],
    about: ["動いているところは、ここで見てね"],
  },
  {
    at: "#gallery",
    say: ["画像を押すと大きくなるよ"],
    about: ["画面や図をまとめてあるよ"],
  },
  {
    at: "#timeline",
    say: ["始まりから今までの流れだよ"],
    about: ["右上から History に飛べるよ"],
  },
  { at: "#related", say: ["つながっているものも見てみて"], about: ["関係のある作品や活動だよ"] },
  { at: "#others", say: ["ほかのも見ていく？"], about: ["ほかの作品・活動への近道だよ"] },
];

/** パスの先頭一致で選ぶ（上から順に調べる） */
export const pageLines: [prefix: string, lines: PageLines][] = [
  [
    "/home",
    {
      item: "glasses",
      itemAt: "#name",
      arrive: ["やあ、案内するよ", "いっしょに見ていこう"],
      about: ["ここがホーム。全体の入り口だよ"],
      spots: [
        {
          at: "#name",
          say: ["くわしいプロフィールは About だよ"],
          about: ["この人の名前と、ひとこと紹介"],
        },
        { at: ".elsewhere", say: ["外のアカウントにも行けるよ"] },
        {
          at: "#highlights",
          item: "cup",
          say: ["作品名を押すと、その作品へ", "全部見るなら右上の一覧から"],
          about: ["主な受賞を選んであるよ"],
        },
        {
          at: "#featured",
          item: "box",
          say: ["カードを押すと、くわしい話へ"],
          about: ["まず見てほしい作品だよ"],
        },
        {
          at: "#activities",
          item: "flag",
          say: ["作品のほかに、こういう活動もしてるよ"],
          about: ["作品以外の、主な活動だよ"],
        },
        {
          at: "#recent",
          item: "clock",
          say: ["時系列で見るなら History へ"],
          about: ["新しい出来事から並んでるよ"],
        },
        {
          at: "#articles",
          item: "paper",
          say: ["記事は外のサイトで開くよ"],
          about: ["書いた記事と、発表"],
        },
      ],
    },
  ],
  [
    "/works/",
    {
      item: "box",
      arrive: ["くわしく見ていこう"],
      about: ["作品のくわしいページだよ"],
      spots: detailSpots,
    },
  ],
  [
    "/works",
    {
      item: "box",
      arrive: ["作品の一覧だよ", "気になるのから見てみて"],
      about: ["作品が作り方ごとに並んでるよ"],
      spots: [
        {
          at: "#featured",
          say: ["まずは代表作から"],
          about: ["いちばん見てほしい作品たち"],
        },
        { at: "#team", say: ["チームで作ったものだよ"], about: ["何人かで作った作品だよ"] },
        { at: "#solo", say: ["ひとりで作ったものだよ"], about: ["ひとりで作った作品だよ"] },
        {
          at: "#creative",
          say: ["こっちは動画と数学の話"],
          about: ["動画と、数のふしぎを調べたもの"],
        },
        { at: "#class", say: ["授業で作ったものだよ"], about: ["授業で作った作品だよ"] },
      ],
    },
  ],
  [
    "/activities/",
    {
      item: "flag",
      arrive: ["活動の中身を見ていこう"],
      about: ["活動のくわしいページだよ"],
      spots: detailSpots,
    },
  ],
  [
    "/activities",
    {
      item: "flag",
      arrive: ["作品以外の活動をまとめたよ"],
      about: ["企画や運営など、作品以外の活動だよ"],
      spots: [
        {
          at: "#event",
          say: ["イベントを企画して、運営したよ"],
          about: ["イベントの企画と運営"],
        },
        {
          at: "#project",
          say: ["プロジェクトの一員やスタッフとして"],
          about: ["学生プロジェクトと、スタッフの活動"],
        },
        { at: "#other", say: ["ほかの活動も少しあるよ"], about: ["そのほかの活動だよ"] },
      ],
    },
  ],
  [
    "/about",
    {
      item: "glasses",
      arrive: ["この人のこと、紹介するね"],
      about: ["プロフィールのページだよ"],
      spots: [
        { at: ".toc", say: ["目次から見たい所へ飛べるよ"] },
        { at: "#profile", about: ["まずは自己紹介から"] },
        {
          at: "#approach",
          item: "question",
          say: ["作るときに大事にしてることだよ"],
          about: ["開発の考え方が書いてあるよ"],
        },
        {
          at: "#awards",
          item: "cup",
          say: ["作品名を押すと、その作品へ"],
          about: ["受賞と発表を新しい順に"],
        },
        {
          at: "#skills",
          item: "box",
          say: ["技術ごとに、使った作品が並んでるよ"],
          about: ["使ってきた技術の一覧だよ"],
        },
        { at: "#education", item: "paper", say: ["通ってきた学校だよ"], about: ["学歴だよ"] },
        {
          at: "#academics",
          item: "clock",
          say: ["学んだことと資格のまとめ"],
          about: ["授業や資格のことだよ"],
        },
        { at: "#likes", say: ["ちょっとひと休み"], about: ["好きなものの話"] },
        {
          at: "#links",
          item: "flag",
          say: ["外のアカウントはここから"],
          about: ["GitHub などへのリンクだよ"],
        },
      ],
    },
  ],
  [
    "/articles",
    {
      item: "paper",
      arrive: ["記事と発表の一覧だよ"],
      about: ["書いたものと話したものの一覧"],
      spots: [
        {
          at: "#articles",
          say: ["タイトルを押すと外のサイトで開くよ"],
          about: ["書いた記事だよ"],
        },
        { at: "#presentations", say: ["発表したものだよ"], about: ["タイトルから中身へ飛べるよ"] },
      ],
    },
  ],
  [
    "/history",
    {
      item: "clock",
      arrive: ["作品と活動を時間の順に並べたよ"],
      about: ["作品と活動の年表だよ"],
      spots: [
        {
          at: ".toolbar",
          say: ["分類や期間で絞り込めるよ"],
          about: ["見たいものだけに絞れるよ"],
        },
        {
          at: ".chart",
          say: ["棒の長さが続いた期間だよ", "名前を押すと中身へ飛べるよ"],
          about: ["一年を十二か月の目盛りで並べてるよ"],
        },
        { at: ".events", say: ["その年の出来事だよ"], about: ["受賞や公開の出来事を並べてるよ"] },
      ],
    },
  ],
  [
    "/",
    {
      item: "question",
      itemAt: "[data-logo-wrap]",
      arrive: ["いらっしゃい"],
      about: ["ここは入り口。Open から入ってね"],
      spots: [
        {
          at: "[data-entrance-link]",
          say: ["Open から入れるよ", "Enter キーでも入れるよ"],
        },
      ],
    },
  ],
];

/** 404 など、どれにも当たらないページ */
const fallback: PageLines = {
  item: "question",
  arrive: ["あれ、ここには何もないみたい", "上のメニューから戻れるよ"],
  about: ["迷子になっちゃったね。上のメニューから戻ろう"],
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
  bigFall: ["……平気だよ", "着地、成功", "いてて"],
  /** とても高い所から落ちた */
  hugeFall: ["目が回る〜", "いまの見てた？"],
  /** 置いていかれて、追いかけてきた */
  catchUp: ["待って〜", "置いてかないで"],
  /** 跳び板で上がってきた */
  spring: ["びよーん", "よいしょっ"],
  /** 立つ所がなくて足場を作った */
  makeRest: ["足場、作っちゃった"],
  /** 跳んだ（ときどき） */
  jump: ["えいっ", "とう"],
  /** 文字に重なっていたので退いた */
  flee: ["おっと、じゃまだったね", "ごめん、どくね"],
  /** 物を拾った */
  pick: ["交換っと", "これ、借りるね", "拾った！"],
  /** 掴まれた */
  grab: ["わっ", "どこ行くの？", "はなして〜"],
  /** 投げられた・落とされた */
  drop: ["おっとと", "戻るね"],
  /** ページの終わり */
  end: ["最後まで見てくれてありがとう", "ここでおしまい"],
  /** 押された（場所の説明がないとき・ときどき） */
  poke: ["なに？", "くすぐったい", "ここにいるよ", "掴んで運べるよ"],
  /** しばらく落ち着いている */
  idle: ["ふむふむ", "ゆっくりどうぞ"],
  /** 眠くなった */
  sleep: ["ふぁ……"],
  /** 入口：画面が反転した・戻った */
  invert: ["反転したね。もう一回押すと戻るよ", "白と黒が入れ替わった！"],
  revert: ["もとに戻ったよ"],
};
