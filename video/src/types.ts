/** 収録（record/）が書く take.json の形 */
export type Rect = { x: number; y: number; width: number; height: number };
export type FrameState = {
  x: number;
  y: number;
  down: boolean;
  visible: boolean;
  url: string;
  /** カーソルの下の要素の CSS の cursor（default / pointer / grab / grabbing など） */
  kind: string;
  /** 追っている要素の箱（収録の follow で指定した名前ごと） */
  boxes?: Record<string, Rect | null>;
  /** ページの様子：スクロール位置と、キャラクターの持ち物・台詞 */
  page?: { scrollY: number; maxY: number; holding: string; say: string };
};
export type Mark = { name: string; frame: number; rect?: Rect };
export type Take = {
  fps: number;
  site: string;
  viewport: { width: number; height: number };
  scale: number;
  frames: string[];
  states: FrameState[];
  marks: Mark[];
};
