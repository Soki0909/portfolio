import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";
import { LANE_KEYS } from "./data/lanes";

/** "2026"、"2026-08"、"2026-08-22" のいずれか */
const partialDate = z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/, {
  message: "日付は YYYY、YYYY-MM、YYYY-MM-DD のいずれか",
});

/** 作品・活動から History の期間を作るための情報。表示には label を使う。 */
const period = z.object({
  /** 表示用の文言（例：2026年8月〜） */
  label: z.string(),
  start: partialDate,
  /** null は継続中 */
  end: partialDate.nullable(),
  /** start / end が表示用の文言より粗い・推定である（学期など）。History で端をぼかして示す */
  approximate: z.boolean().default(false),
  /** この時期から新しい開発をせず、保守・運用している（原稿の記録用） */
  maintenanceFrom: partialDate.optional(),
});

const link = z.object({
  label: z.string(),
  url: z.url(),
  /**
   * リンクの種類。主リンク（詳細の冒頭・代表カードで目立たせるもの）の選択に使う。
   * site: 動くサイト / download: 入手 / video: 紹介動画 / repo: リポジトリ /
   * article: 記事 / doc: 論文・解説 / info: 大会・広報などの外部情報
   */
  kind: z.enum(["site", "download", "video", "repo", "article", "doc", "info"]),
});

/** "works/{id}" または "activities/{id}" */
const itemRef = z.string().regex(/^(works|activities)\/[a-z0-9-]+$/);

const itemBase = z.object({
  title: z.string(),
  /** 一覧と詳細の冒頭に出す一文 */
  summary: z.string(),
  /** 同じグループ内の並び順（小さいほど先） */
  order: z.number().int(),
  period,
  /** 一覧で期間の横に出す一行の成果 */
  highlight: z.string().optional(),
  /** 詳細の「成果」 */
  achievements: z.string().optional(),
  /** 詳細の「役割」 */
  role: z.string().optional(),
  /** 詳細の「現在」：継続開発中・保守・運用中・準備中など、期間だけでは分からない状態 */
  status: z.string().optional(),
  tech: z.array(z.string()).default([]),
  links: z.array(link).default([]),
  related: z.array(itemRef).default([]),
  /** 作品・活動以外のサイト内参照（例：About の学修・資格） */
  seeAlso: z.array(z.object({ label: z.string(), href: z.string().startsWith("/") })).default([]),
  /** History の表示名と原稿上の分類。棒の表示分類はコレクションから決まる。 */
  history: z
    .object({
      title: z.string().optional(),
      lane: z.enum(LANE_KEYS).optional(),
    })
    .default({}),
});

const works = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/works" }),
  schema: itemBase.extend({
    group: z.enum(["featured", "team", "solo", "creative", "class"]),
    /** 開発形態（チーム開発・個人開発など）。原稿に根拠があるものだけ書く */
    form: z.string().optional(),
    /** 動画。poster は再生前に見せる 1 枚（public 以下のパス。#158） */
    videos: z
      .array(
        z.object({
          title: z.string(),
          src: z.string().startsWith("/"),
          poster: z.string().startsWith("/").optional(),
        }),
      )
      .default([]),
  }),
});

const activities = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/activities" }),
  schema: itemBase.extend({
    group: z.enum(["event", "project", "other"]),
    /** Home の「主な活動」に出す順（省略時は出さない） */
    homeOrder: z.number().int().optional(),
  }),
});

/** History の出来事。受賞・発表は About の表にも使う。 */
const events = defineCollection({
  loader: file("./src/content/events.yaml"),
  schema: z.object({
    start: partialDate,
    end: partialDate.optional(),
    /** 日付の表示を上書きする（例：2024年夏まで） */
    dateLabel: z.string().optional(),
    lane: z.enum(LANE_KEYS),
    /** History での見出し */
    title: z.string(),
    /** 関連する作品・活動 */
    ref: itemRef.optional(),
    /** 作品・活動以外の参照先（例：/about#academics） */
    href: z.string().startsWith("/").optional(),
    /** About の「受賞・発表」に載せる場合の正式な表記 */
    award: z.string().optional(),
    /** Home 冒頭の「主な実績」に出す順（1〜3程度。省略時は出さない） */
    highlight: z.number().int().positive().optional(),
    /** 主な実績で、大会名と賞を分けて組むときの大会名（title の前半と同じ文言） */
    contest: z.string().optional(),
    /** 同じく賞の名前（title の後半と同じ文言） */
    prize: z.string().optional(),
    planned: z.boolean().default(false),
    /** ハッカソンの出来事（主な実績で大会名の前に示す。#221） */
    hackathon: z.boolean().default(false),
    /** 受賞・発表のうち、賞ではないもの（展示・発表・決勝進出など）。トロフィーを付けない（#157） */
    showcase: z.boolean().default(false),
  }),
});

const articles = defineCollection({
  loader: file("./src/content/articles.yaml"),
  schema: z.object({
    kind: z.enum(["article", "presentation"]),
    title: z.string(),
    date: partialDate,
    venue: z.string(),
    note: z.string().optional(),
    url: z.url(),
    related: z.array(itemRef).default([]),
  }),
});

export const collections = { works, activities, events, articles };
