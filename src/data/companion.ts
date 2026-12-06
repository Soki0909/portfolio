/**
 * 相棒（components/Companion.astro・scripts/companion.ts）の性格・台詞・持ち物。
 *
 * 性格：好奇心が強くて、少しせっかちな、気さくな案内役。高い所から落ちても平気なふりをする。
 * 口調は友だちに話すような常体（「〜だよ」「〜してみて」）。案内する立場で、見方・使い方を補う。
 * 台詞は装飾（aria-hidden）。掲載内容の事実（数値・役割・受賞など）は言わない（作らない）。
 */
import type { BuddyItem } from "../components/Buddy.astro";

/*
 * ページと場所の取り決め（docs/operations.md）
 *
 * - ページの種類（PageKey）は、各ページが BaseLayout の `page` で名乗る。新しい種類のページを足すと、
 *   ここに項目がない限り型検査で止まる（404 の台詞が出る、といった取り違えを起こさない）。
 * - ページの中の場所は、要素が `data-spot="キー"` で名乗る。SectionHeading は id をそのまま場所の
 *   キーにするので、見出しを足せば場所も増える。台詞を書いていない場所では、押したときに
 *   見出しの文字から「ここは『…』だよ」と言う（templates.about）。
 * - ここに書いた場所のキーがどのページにもないと、`pnpm verify:dist` が失敗する
 *   （id を変えて台詞と持ち物が黙って消える、を防ぐ）。
 */

export interface Spot {
  /** そこに置いてある物（相棒が通りかかると拾い、持っていた物を置いていく） */
  item?: BuddyItem;
  /** そこに着いたときの一言（その場所を見ているあいだに一度だけ）。見方・使い方の補足 */
  say?: string[];
  /** 押されたときの一言：ここが何の場所か（省略時は見出しから作る） */
  about?: string[];
}

export interface PageLines {
  /** ページの持ち物（直接開いたときに持っている。ほかのページから来たときは itemAt に置いてある） */
  item: BuddyItem;
  /** ページの持ち物を置いておく場所のキー（既定はページ見出し "title"） */
  itemAt?: string;
  /** ページに着いたときの一言 */
  arrive: string[];
  /** 押されたときの一言：このページが何か（場所に当たらないとき） */
  about?: string[];
  /** 場所ごとの持ち物と一言（キーは data-spot） */
  spots?: Record<string, Spot>;
}

/** 作品・活動の詳細ページで共通の場所（components/ItemDetail.astro） */
const detailSpots: Record<string, Spot> = {
  actions: {
    say: ["ここから実物を見に行けるよ"],
    about: ["動画やリポジトリへの入り口だよ"],
  },
  body: { about: ["どんなものか、ここで分かるよ"] },
  videos: {
    say: ["動画はこのまま再生できるよ"],
    about: ["動いているところは、ここで見てね"],
  },
  gallery: {
    say: ["画像を押すと大きくなるよ"],
    about: ["画面や図をまとめてあるよ"],
  },
  timeline: {
    say: ["始まりから今までの流れだよ"],
    about: ["右上から History に飛べるよ"],
  },
  related: { say: ["つながっているものも見てみて"], about: ["関係のある作品や活動だよ"] },
  others: { say: ["ほかのも見ていく？"], about: ["ほかの作品・活動への近道だよ"] },
  // 作品のキャラクターが並ぶ床（components/RecooplayCrew.astro）。着いたときの一言は掛け合いに任せる
  crew: { about: ["この作品の仲間たちだよ"] },
};

export const pageLines = {
  entrance: {
    item: "question",
    itemAt: "logo",
    arrive: ["いらっしゃい"],
    about: ["ここは入り口。Open から入ってね"],
    spots: { open: { say: ["Open から入れるよ", "Enter キーでも入れるよ"] } },
  },
  home: {
    item: "glasses",
    itemAt: "name",
    arrive: ["やあ、案内するよ", "いっしょに見ていこう"],
    about: ["ここがホーム。全体の入り口だよ"],
    spots: {
      name: {
        say: ["くわしいプロフィールは About だよ"],
        about: ["この人の名前と、ひとこと紹介"],
      },
      elsewhere: { say: ["外のアカウントにも行けるよ"] },
      highlights: {
        item: "cup",
        say: ["作品名を押すと、その作品へ", "全部見るなら右上の一覧から"],
        about: ["主な受賞を選んであるよ"],
      },
      featured: {
        item: "box",
        say: ["カードを押すと、くわしい話へ"],
        about: ["まず見てほしい作品だよ"],
      },
      activities: {
        item: "flag",
        say: ["作品のほかに、こういう活動もしてるよ"],
        about: ["作品以外の、主な活動だよ"],
      },
      recent: {
        item: "clock",
        say: ["時系列で見るなら History へ"],
        about: ["新しい出来事から並んでるよ"],
      },
      articles: {
        item: "paper",
        say: ["記事は外のサイトで開くよ"],
        about: ["書いた記事と、発表"],
      },
    },
  },
  works: {
    item: "box",
    arrive: ["作品の一覧だよ", "気になるのから見てみて"],
    about: ["作品が作り方ごとに並んでるよ"],
    // 分類（featured 以外）は data/lanes.ts から増えるので、台詞は書かなくても見出しから作られる
    spots: {
      featured: { say: ["まずは代表作から"], about: ["いちばん見てほしい作品たち"] },
      team: { say: ["チームで作ったものだよ"], about: ["何人かで作った作品だよ"] },
      solo: { say: ["ひとりで作ったものだよ"], about: ["ひとりで作った作品だよ"] },
      creative: { say: ["こっちは動画と数学の話"], about: ["動画と、数のふしぎを調べたもの"] },
      class: { say: ["授業で作ったものだよ"], about: ["授業で作った作品だよ"] },
    },
  },
  work: {
    item: "box",
    arrive: ["くわしく見ていこう"],
    about: ["作品のくわしいページだよ"],
    spots: detailSpots,
  },
  activities: {
    item: "flag",
    arrive: ["作品以外の活動をまとめたよ"],
    about: ["企画や運営など、作品以外の活動だよ"],
    spots: {
      event: { say: ["イベントを企画して、運営したよ"], about: ["イベントの企画と運営"] },
      project: {
        say: ["プロジェクトの一員やスタッフとして"],
        about: ["学生プロジェクトと、スタッフの活動"],
      },
      other: { say: ["ほかの活動も少しあるよ"], about: ["そのほかの活動だよ"] },
    },
  },
  activity: {
    item: "flag",
    arrive: ["活動の中身を見ていこう"],
    about: ["活動のくわしいページだよ"],
    spots: detailSpots,
  },
  about: {
    item: "glasses",
    arrive: ["この人のこと、紹介するね"],
    about: ["プロフィールのページだよ"],
    spots: {
      toc: { say: ["目次から見たい所へ飛べるよ"] },
      profile: { about: ["まずは自己紹介から"] },
      approach: {
        item: "question",
        say: ["作るときに大事にしてることだよ"],
        about: ["開発の考え方が書いてあるよ"],
      },
      awards: {
        item: "cup",
        say: ["作品名を押すと、その作品へ"],
        about: ["受賞と発表を新しい順に"],
      },
      skills: {
        item: "box",
        say: ["技術ごとに、使った作品が並んでるよ"],
        about: ["使ってきた技術の一覧だよ"],
      },
      education: { item: "paper", say: ["通ってきた学校だよ"], about: ["学歴だよ"] },
      academics: {
        item: "clock",
        say: ["学んだことと資格のまとめ"],
        about: ["授業や資格のことだよ"],
      },
      likes: { say: ["ちょっとひと休み"], about: ["好きなものの話"] },
      links: {
        item: "flag",
        say: ["外のアカウントはここから"],
        about: ["GitHub などへのリンクだよ"],
      },
    },
  },
  articles: {
    item: "paper",
    arrive: ["記事と発表の一覧だよ"],
    about: ["書いたものと話したものの一覧"],
    spots: {
      articles: { say: ["タイトルを押すと外のサイトで開くよ"], about: ["書いた記事だよ"] },
      presentations: { say: ["発表したものだよ"], about: ["タイトルから中身へ飛べるよ"] },
    },
  },
  history: {
    item: "clock",
    arrive: ["作品と活動を時間の順に並べたよ"],
    about: ["作品と活動の年表だよ"],
    spots: {
      toolbar: { say: ["分類や期間で絞り込めるよ"], about: ["見たいものだけに絞れるよ"] },
      chart: {
        say: ["棒の長さが続いた期間だよ", "名前を押すと中身へ飛べるよ"],
        about: ["一年を十二か月の目盛りで並べてるよ"],
      },
      events: { say: ["その年の出来事だよ"], about: ["受賞や公開の出来事を並べてるよ"] },
    },
  },
  notFound: {
    item: "question",
    arrive: ["あれ、ここには何もないみたい", "上のメニューから戻れるよ"],
    about: ["迷子になっちゃったね。上のメニューから戻ろう"],
  },
} satisfies Record<string, PageLines>;

/** ページの種類（BaseLayout の page） */
export type PageKey = keyof typeof pageLines;

/** 台詞の型紙（{label} は場所の見出しの文字） */
export const templates = {
  /** 台詞を書いていない場所を押されたとき */
  about: ["ここは「{label}」だよ"],
};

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

/*
 * 作品のキャラクターと相棒の掛け合い（components/RecooplayCrew.astro・scripts/crew.ts）。
 * キャラクターも装飾（aria-hidden）なので、掲載内容の事実（人数・数値・受賞など）は言わせない。
 * 名前・性格は作品の資料に定めがないため、目の形と資料のアニメーションでの振る舞いから付けた。
 * - p1（丸い目）：素直なまとめ役。歩く係
 * - p2（四角い目）：几帳面。見る向きの係
 * - p3（細い目）：マイペース。ボタンの係
 * - p4（吊り目）：やんちゃで負けず嫌い。交代で入る
 * 掛け合いは [話し手, 一言] の並び。話し手 buddy は相棒。床が画面に見えているあいだ、間をあけて順に演じる。
 * 分担操作（coop）は、作品の「1 人のキャラクターをみんなで動かす」を相棒で演じる場面。場面ごとに 4 人の担当
 * （移動・視点・ジャンプ・ダッシュ）が決まり、画面にそのコントローラーが出る。[話し手, 一言, "press"] で
 * 話し手が担当の操作を押して相棒を動かす（move：歩く、look：向きを変える、jump：跳ぶ、dash：駆ける）。
 * "sync" は 4 人そろって押し、相棒が大きく跳ぶ。会いに来ていない相棒は動かない（台詞だけ進む）
 */
export type CrewSpeaker = "buddy" | "p1" | "p2" | "p3" | "p4";
export type CrewMember = Exclude<CrewSpeaker, "buddy">;
export type CrewRole = "move" | "look" | "jump" | "dash";
export type CrewLine = [CrewSpeaker, string] | [CrewMember, string, "press" | "sync"];

export interface CrewCoop {
  roles: Record<CrewMember, CrewRole>;
  lines: CrewLine[];
}

export interface CrewLines {
  /** 掛け合い */
  talks: [CrewSpeaker, string][][];
  /** 分担操作の場面（掛け合いと交互に演じる） */
  coop: CrewCoop[];
  /** 押されたときの一言（キャラクターごと）。押されると、その子のいつもの担当で相棒を動かす */
  poke: Record<CrewMember, string[]>;
  /** 押されたときに使う、いつもの担当 */
  usual: Record<CrewMember, CrewRole>;
}

export const crews = {
  recooplay: {
    talks: [
      [
        ["buddy", "この子たち、だれ？"],
        ["p1", "みんなで1人を動かすんだ"],
      ],
      [
        ["buddy", "1人を、みんなで？"],
        ["p2", "ぼくは見る向きの係"],
      ],
      [
        ["p1", "歩くのはぼくにまかせて"],
        ["p3", "……押すのは、わたし"],
      ],
      [
        ["p4", "おれも入れてよ！"],
        ["p1", "じゃあ次の交代でね"],
      ],
      [
        ["p1", "せーので跳ぶよ"],
        ["p4", "せーの！……早かった？"],
      ],
      [
        ["p2", "右、右を見て"],
        ["p1", "いま歩いてるってば"],
      ],
      [
        ["p3", "交代の時間だね"],
        ["p4", "えっ、いいとこなのに"],
      ],
      [
        ["buddy", "ぼくも混ざっていい？"],
        ["p1", "じゃあ応援係ね"],
        ["buddy", "がんばれー"],
      ],
      [
        ["p4", "いまの、決まった！"],
        ["p2", "前、ちゃんと見てたもん"],
      ],
      [
        ["buddy", "声をかけ合うんだね"],
        ["p3", "ひとりより、にぎやか"],
      ],
    ],
    coop: [
      {
        roles: { p1: "move", p2: "look", p3: "jump", p4: "dash" },
        lines: [
          ["p1", "分担操作、開始！"],
          ["buddy", "えっ、ぼくを動かすの？"],
          ["p1", "まずは歩くよ", "press"],
          ["p2", "こっち向いて", "press"],
          ["buddy", "前が見えない……"],
          ["p3", "……跳ぶ", "press"],
          ["p4", "いっけー！", "press"],
          ["buddy", "目が回る〜"],
        ],
      },
      {
        roles: { p1: "jump", p2: "move", p3: "dash", p4: "look" },
        lines: [
          ["p3", "交代の時間！"],
          ["p4", "えー、見る係？"],
          ["p2", "歩くの、はじめて", "press"],
          ["p4", "じゃあ後ろ向き", "press"],
          ["buddy", "逆、逆！"],
          ["p1", "跳んでごまかそう", "press"],
        ],
      },
      {
        roles: { p1: "move", p2: "look", p3: "jump", p4: "dash" },
        lines: [
          ["p1", "息を合わせよう"],
          ["buddy", "ちゃんと合わせてね"],
          ["p1", "せーの！", "sync"],
          ["p4", "決まった！"],
          ["buddy", "いまの、息ぴったり"],
        ],
      },
      {
        roles: { p1: "dash", p2: "jump", p3: "look", p4: "move" },
        lines: [
          ["p4", "移動、もらった！", "press"],
          ["p4", "もう一回！", "press"],
          ["buddy", "せわしない〜"],
          ["p1", "走るのはこっち", "press"],
          ["p3", "……こっちも見て", "press"],
          ["p2", "最後は跳んで締め", "press"],
        ],
      },
    ],
    poke: {
      p1: ["歩く係だよ", "押した？ じゃあ歩こう"],
      p2: ["見る向きはまかせて", "くるっと向きを変えるよ"],
      p3: ["ボタン、押していい？", "……跳ぶ"],
      p4: ["次はおれの番！", "全速力！"],
    },
    usual: { p1: "move", p2: "look", p3: "jump", p4: "dash" },
  },
} satisfies Record<string, CrewLines>;
