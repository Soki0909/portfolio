/**
 * コンテンツの読み込みと参照解決。
 * 関連 ID・出来事の参照先が存在しない場合はビルド時にエラーにする。
 */
import { getCollection, type CollectionEntry } from "astro:content";
import type { LaneKey } from "../data/lanes";
import { compareDates, toIsoDay } from "./dates";
import { buildHistory, type EventInput, type HistoryData, type PeriodInput } from "./history";

export type Work = CollectionEntry<"works">;
export type Activity = CollectionEntry<"activities">;
export type Item = Work | Activity;
export type EventEntry = CollectionEntry<"events">;
export type Article = CollectionEntry<"articles">;

export const WORK_GROUPS = [
  { key: "featured", label: "代表作品" },
  { key: "team", label: "チーム開発・共同制作" },
  { key: "solo", label: "個人開発" },
  { key: "creative", label: "技術を活かした動画・創作・数理" },
  { key: "learning", label: "学習・試作" },
] as const satisfies readonly { key: Work["data"]["group"]; label: string }[];

export const ACTIVITY_GROUPS = [
  { key: "community", label: "開発コミュニティ・企画運営" },
  { key: "other", label: "その他の活動" },
] as const satisfies readonly { key: Activity["data"]["group"]; label: string }[];

const byOrder = (a: Item, b: Item) => a.data.order - b.data.order;

export function refOf(item: Item): string {
  return `${item.collection}/${item.id}`;
}

export function hrefOf(item: Item): string {
  return `/${item.collection}/${item.id}`;
}

/** 作品・活動の History 上のレーン */
export function laneOf(item: Item): LaneKey {
  return item.data.history.lane ?? (item.collection === "works" ? "dev" : "org");
}

export function kindLabel(item: Item): string {
  return item.collection === "works" ? "作品" : "活動";
}

interface Store {
  works: Work[];
  activities: Activity[];
  items: Map<string, Item>;
  events: EventEntry[];
  articles: Article[];
}

let cache: Promise<Store> | undefined;

async function load(): Promise<Store> {
  const [works, activities, events, articles] = await Promise.all([
    getCollection("works"),
    getCollection("activities"),
    getCollection("events"),
    getCollection("articles"),
  ]);
  const items = new Map<string, Item>();
  for (const item of [...works, ...activities]) items.set(refOf(item), item);

  const errors: string[] = [];
  const check = (ref: string | undefined, where: string) => {
    if (ref && !items.has(ref)) errors.push(`${where}: 参照先 ${ref} が存在しません`);
  };
  for (const item of items.values()) {
    for (const r of item.data.related) {
      check(r, refOf(item));
      if (r === refOf(item)) errors.push(`${refOf(item)}: 自分自身を関連に含めています`);
    }
  }
  for (const e of events) {
    check(e.data.ref, `events/${e.id}`);
    if (!e.data.ref && !e.data.href) errors.push(`events/${e.id}: ref か href が必要です`);
  }
  for (const a of articles) for (const r of a.data.related) check(r, `articles/${a.id}`);
  if (errors.length) throw new Error(`コンテンツの参照エラー:\n${errors.join("\n")}`);

  return {
    works: works.sort(byOrder),
    activities: activities.sort(byOrder),
    items,
    events: events.sort((a, b) => compareDates(b.data.start, a.data.start)),
    articles: articles.sort((a, b) => compareDates(b.data.date, a.data.date)),
  };
}

function store(): Promise<Store> {
  cache ??= load();
  return cache;
}

export async function getWorks(): Promise<Work[]> {
  return (await store()).works;
}

export async function getActivities(): Promise<Activity[]> {
  return (await store()).activities;
}

/** 新しい順 */
export async function getEvents(): Promise<EventEntry[]> {
  return (await store()).events;
}

/** 新しい順 */
export async function getArticles(): Promise<Article[]> {
  return (await store()).articles;
}

export async function getItem(ref: string): Promise<Item> {
  const item = (await store()).items.get(ref);
  if (!item) throw new Error(`参照先 ${ref} が存在しません`);
  return item;
}

export async function getItems(refs: readonly string[]): Promise<Item[]> {
  return Promise.all(refs.map(getItem));
}

/** 作品・活動に関係する出来事（新しい順） */
export async function getEventsFor(item: Item): Promise<EventEntry[]> {
  const ref = refOf(item);
  return (await getEvents()).filter((e) => e.data.ref === ref);
}

/** About の「受賞・発表」：award を持つ出来事（新しい順） */
export async function getAwards(): Promise<(EventEntry & { item: Item | undefined })[]> {
  const events = (await getEvents()).filter((e) => e.data.award);
  return Promise.all(
    events.map(async (e) => ({ ...e, item: e.data.ref ? await getItem(e.data.ref) : undefined })),
  );
}

const PAGE_TITLES: Record<string, string> = {
  "/about": "About",
  "/articles": "Articles",
};

async function toEventInput(e: EventEntry): Promise<EventInput> {
  const item = e.data.ref ? await getItem(e.data.ref) : undefined;
  const href = item ? hrefOf(item) : e.data.href!;
  return {
    id: e.id,
    title: e.data.title,
    lane: e.data.lane,
    start: e.data.start,
    end: e.data.end,
    dateLabel: e.data.dateLabel,
    planned: e.data.planned,
    ref: e.data.ref,
    href,
    targetTitle: item ? item.data.title : (PAGE_TITLES[href.split("#")[0] ?? ""] ?? "About"),
  };
}

export async function getHistory(today: Date = new Date()): Promise<HistoryData> {
  const { items, events } = await store();
  const periods: PeriodInput[] = [...items.values()].map((item) => ({
    ref: refOf(item),
    title: item.data.history.title ?? item.data.title,
    href: hrefOf(item),
    lane: laneOf(item),
    label: item.data.period.label,
    start: item.data.period.start,
    end: item.data.period.end,
    approximate: item.data.period.approximate,
  }));
  return buildHistory(periods, await Promise.all(events.map(toEventInput)), {
    today: toIsoDay(today),
    chartStartYear: 2023,
  });
}

/** ref → 表示名とリンク（出来事・記事から作品・活動へリンクするとき） */
export async function getTargetMap(): Promise<Map<string, { title: string; href: string }>> {
  const { items } = await store();
  return new Map(
    [...items].map(([ref, item]) => [ref, { title: item.data.title, href: hrefOf(item) }]),
  );
}

/** 画像枠を出す作品・活動（代表作品・チーム開発・Home に出す活動） */
export function hasVisual(item: Item): boolean {
  if (item.collection === "works")
    return item.data.group === "featured" || item.data.group === "team";
  return item.data.homeOrder !== undefined;
}
