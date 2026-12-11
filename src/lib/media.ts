/**
 * 作品・活動の画像。src/data/media.json（参照 ID → 画像と出典）と src/assets/items/ の画像を結び付ける。
 * 画像は本人またはチームの公開リポジトリ・紹介動画・サイトから集めたもの（人物の顔・個人情報が写るものは除く）。
 * 1 枚目をカバーにする。
 */
import type { ImageMetadata } from "astro";
import data from "../data/media.json";

const files = import.meta.glob<{ default: ImageMetadata }>("../assets/items/*/*.webp", {
  eager: true,
});

export interface MediaImage {
  src: ImageMetadata;
  alt: string;
  /**
   * サムネイル（16:9 の枠）での収め方。cover は枠いっぱいに切り抜き、contain は切らずに収める。
   * 省略時は、縦横比が 16:9 に近い（1.6〜2.0）なら cover、それ以外は contain
   */
  fit?: "cover" | "contain";
  /** cover で切り抜くときに残す位置（CSS の object-position。例 "50% 30%"） */
  position?: string;
  /** 撮影者のクレジット（例「撮影：方野 公寛」）。画像に重ねて表示する */
  credit?: string;
}

export interface Media {
  /** 出典（リポジトリ名やサイト） */
  source: string;
  images: MediaImage[];
}

type Entry = {
  source: string;
  images: {
    file: string;
    alt: string;
    fit?: "cover" | "contain";
    position?: string;
    credit?: string;
    /** クレジットの英字表記。共有用の画像（OGP）の帯に使う（integrations/og-images.ts） */
    creditLatin?: string;
  }[];
};
const entries = data as Record<string, Entry>;

export const mediaRefs = Object.keys(entries);

export function mediaOf(ref: string): Media | undefined {
  const e = entries[ref];
  if (!e) return undefined;
  return {
    source: e.source,
    images: e.images.map((i) => {
      const m = files[`../assets/items/${i.file}`];
      if (!m) throw new Error(`画像が見つかりません: ${i.file}`);
      return {
        src: m.default,
        alt: i.alt,
        ...(i.fit && { fit: i.fit }),
        ...(i.position && { position: i.position }),
        ...(i.credit && { credit: i.credit }),
      };
    }),
  };
}
