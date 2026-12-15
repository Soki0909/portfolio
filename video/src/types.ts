/** 収録（record/）が書く take.json の形 */
export type Rect = { x: number; y: number; width: number; height: number };
export type FrameState = { x: number; y: number; down: boolean; visible: boolean; url: string };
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
