/**
 * 原稿上の分類。History の表示では 3 区分にまとめる（lib/history.ts）。
 */
export const LANE_KEYS = ["dev", "org", "award", "output", "other", "career"] as const;
export type LaneKey = (typeof LANE_KEYS)[number];
