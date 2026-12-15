/**
 * カーソル。収録で実際にサイトへ送った位置をそのまま描く（ホバー・クリックと 1 コマもずれない）。
 * 押すと少し沈み、薄い輪が広がって消える。弾み（オーバーシュート）は使わない。
 */
import { Easing, interpolate } from "remotion";
import type { FrameState } from "./types.ts";

const RING = 22;

export const Cursor = ({
  states,
  src,
  scale,
}: {
  states: FrameState[];
  src: number;
  scale: number;
}) => {
  const s = states[src];
  if (!s) return null;
  // 押し具合：直前 4 コマの平均で滑らかにする
  let press = 0;
  for (let i = 0; i < 4; i++) press += states[Math.max(0, src - i)]!.down ? 0.25 : 0;
  // 表示：映し始め・消すときに 10 コマでフェード
  let vis = 0;
  for (let i = 0; i < 10; i++) vis += states[Math.max(0, src - i)]!.visible ? 0.1 : 0;
  // 直近の押した瞬間
  let since = -1;
  for (let i = 0; i < RING && src - i > 0; i++) {
    if (states[src - i]!.down && !states[src - i - 1]!.down) {
      since = i;
      break;
    }
  }
  const ring =
    since >= 0
      ? interpolate(since, [0, RING], [0, 1], { easing: Easing.bezier(0.16, 1, 0.3, 1) })
      : 0;
  const x = s.x * scale;
  const y = s.y * scale;
  const size = 34;
  return (
    <>
      {since >= 0 && (
        <div
          style={{
            position: "absolute",
            left: x,
            top: y,
            width: 56,
            height: 56,
            marginLeft: -28,
            marginTop: -28,
            borderRadius: "50%",
            border: "2px solid rgba(17,17,17,0.55)",
            boxShadow: "0 0 0 1px rgba(255,255,255,0.6)",
            scale: String(0.3 + ring * 0.7),
            opacity: (1 - ring) * 0.8 * vis,
          }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{
          position: "absolute",
          left: x - 3,
          top: y - 2,
          opacity: vis,
          transformOrigin: "3px 2px",
          scale: String(1 - press * 0.12),
          filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.28))",
          overflow: "visible",
        }}
      >
        <path
          d="M3 2 L3 19.5 L7.6 15.4 L10.6 22 L13.6 20.7 L10.7 14.2 L17 14.2 Z"
          fill="#111"
          stroke="#fff"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
};
