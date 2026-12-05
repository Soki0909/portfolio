/**
 * History の分類（レーン）。表示順もこの順。
 * 出来事の原稿上の分類。History の表示では 3 つ（作品・活動・受賞・発表）にまとめる（lib/history.ts）。
 */
export const LANES = [
  { key: "dev", label: "制作" },
  { key: "org", label: "企画運営・課外活動" },
  { key: "award", label: "受賞・発表" },
  { key: "output", label: "発信" },
  { key: "other", label: "その他" },
  { key: "career", label: "経歴" },
] as const;

export type LaneKey = (typeof LANES)[number]["key"];
export const LANE_KEYS = LANES.map((l) => l.key) as [LaneKey, ...LaneKey[]];

export function laneLabel(key: LaneKey): string {
  return LANES.find((l) => l.key === key)?.label ?? key;
}
