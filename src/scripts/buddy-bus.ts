/**
 * 相棒（scripts/companion.ts）と、作品のキャラクター（scripts/guest.ts）のあいだの連絡口。
 * - 相棒は動くたびに足もとの位置を知らせる
 * - キャラクターは立ち止まる点を claims に書いておく。相棒はそこを足場から外し（立ち止まらない）、
 *   キャラクターどうしも避け合う
 * - キャラクターは相棒に、画面の中の立ち止まれる点（standable）を測ってもらう
 * 二つのスクリプトが別々に読み込まれても同じものを使うよう、window に 1 つだけ置く。
 */
export interface BuddySample {
  /** performance.now() */
  t: number;
  /** 足もとの中心（文書座標） */
  x: number;
  y: number;
}
export interface GuestClaim {
  /** 足もとの中心（文書座標）と体の大きさ */
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface BuddyBus {
  /** 相棒の今の足もと（出ていなければ null） */
  pos: BuddySample | null;
  /** 相棒が今向かっている所（歩く・跳ぶ先の足もと）。キャラクターはそこを選ばない */
  target: { x: number; y: number } | null;
  /** 相棒が動いたときに呼ぶ */
  listeners: Set<() => void>;
  /** キャラクターが立ち止まる（立ち止まりに行く）点。キーはキャラクターの名前 */
  claims: Map<string, GuestClaim>;
  /**
   * 画面に見えている足場の上で、幅 w・高さ h の体が立ち止まれる点（区間の端）。
   * 相棒の立っている所と、ほかのキャラクターの点（ignore 以外）は除く。lead だけ先にずらした画面で測る。
   * 相棒がいなければ null
   */
  standable:
    ((w: number, h: number, ignore?: string, lead?: number) => { x: number; y: number }[]) | null;
  /**
   * y1〜y2 の足場の、幅 w・高さ h の体が立てる区間（体の中心は x1 + w/2 〜 x2 - w/2）。
   * 投げられたキャラクターが着地する所を探すのに使う。相棒がいなければ null
   */
  spans:
    | ((
        y1: number,
        y2: number,
        w: number,
        h: number,
        ignore?: string,
      ) => { x1: number; x2: number; y: number }[])
    | null;
}

declare global {
  interface Window {
    __kumeBuddyBus?: BuddyBus;
  }
}

export const buddyBus = (): BuddyBus =>
  (window.__kumeBuddyBus ??= {
    pos: null,
    target: null,
    listeners: new Set(),
    claims: new Map(),
    standable: null,
    spans: null,
  });
