/**
 * 相棒（scripts/companion.ts）と、ページのキャラクター（scripts/crew.ts）のあいだの連絡口。
 * 相棒は動くたびに足もとの位置を流し、仲間はその跡をたどってついてくる。
 * 二つのスクリプトが別々に読み込まれても同じものを使うよう、window に 1 つだけ置く。
 */
export interface BuddySample {
  /** performance.now() */
  t: number;
  /** 足もとの中心（文書座標） */
  x: number;
  y: number;
  /** 宙にいる・掴まれている */
  air: boolean;
}
export interface BuddySpot {
  x: number;
  y: number;
}
export interface BuddyBus {
  /** 直近の足もとの跡（古い順。数秒分） */
  trail: BuddySample[];
  /** 相棒が見えている（出ている）か */
  shown: boolean;
  /** 相棒の体の幅（px） */
  width: number;
  /** 動いたときに呼ぶ */
  listeners: Set<() => void>;
  /**
   * 相棒の近くの、立ち止まれる空いた所を n か所（近い順）。w は 1 体の幅。
   * 相棒が動いている最中など、測れないときは null
   */
  spots: ((n: number, w: number) => BuddySpot[] | null) | null;
}

declare global {
  interface Window {
    __kumeBuddyBus?: BuddyBus;
  }
}

export const buddyBus = (): BuddyBus =>
  (window.__kumeBuddyBus ??= {
    trail: [],
    shown: false,
    width: 44,
    listeners: new Set(),
    spots: null,
  });
