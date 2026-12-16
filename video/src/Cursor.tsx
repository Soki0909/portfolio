/**
 * カーソル（v2、#345）。収録で実際にサイトへ送った位置に、そのときページが指定していた形
 * （CSS の cursor）で描く。Windows の既定のカーソルにならい、白地に黒い縁。
 *
 * - default：矢印 / pointer：指差しの手 / grab：開いた手 / grabbing：閉じた手
 * - カメラの外（出力の座標）で描く。寄ったときは少しだけ大きくする（1 + 0.4 ×（倍率 − 1）、agent-screenplay）
 * - クリックでは少し沈み、薄い輪が広がる。掴んでいるあいだは閉じた手そのものが「押している」ことを示す
 */
import { Easing, interpolate } from "remotion";
import { project, toOut, type Pose } from "./camera.ts";
import type { FrameState } from "./types.ts";

const RING = 22;
/** 32 単位の字形を、等倍のとき何 px で描くか */
const SIZE = 52;

type Glyph = { hot: [number, number]; body: React.ReactNode };

/** 黒い縁を太く描いてから、同じ形を白で塗る（指のあいだの細い隙間が、黒い線として残る） */
const Two = ({ children, edge = 2.6 }: { children: React.ReactNode; edge?: number }) => (
  <>
    <g fill="#111" stroke="#111" strokeWidth={edge} strokeLinejoin="round" strokeLinecap="round">
      {children}
    </g>
    <g fill="#fff" stroke="none">
      {children}
    </g>
  </>
);

const finger = (x: number, top: number, bottom: number, w = 3.5) => (
  <rect key={`${x}-${top}`} x={x} y={top} width={w} height={bottom - top} rx={w / 2} />
);

/** 親指は太い線で描く（縁は線を太くして作る） */
const Thumb = ({ d, w }: { d: string; w: number }) => (
  <>
    <path d={d} stroke="#111" strokeWidth={w + 2.6} strokeLinecap="round" fill="none" />
    <path d={d} stroke="#fff" strokeWidth={w} strokeLinecap="round" fill="none" />
  </>
);

const GLYPHS: Record<string, Glyph> = {
  default: {
    hot: [1.5, 1.5],
    body: (
      <path
        d="M1.5 1.5 L1.5 25 L7.1 19.8 L10.9 28.5 L14.5 26.9 L10.8 18.5 L18.3 18.5 Z"
        fill="#fff"
        stroke="#111"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
    ),
  },
  pointer: {
    hot: [10, 1.6],
    body: (
      <>
        <path
          d="M10 1.6c1.2 0 2 .9 2 2v8.2c.4-.6 1-.9 1.8-.9 1.1 0 1.9.8 2 1.8.4-.5 1-.8 1.7-.8 1.1 0 1.9.8 2 1.9.4-.4.9-.6 1.5-.6 1.2 0 2 .9 2 2v5.5c0 4-2.7 7-6.6 7h-3.2c-2.2 0-3.7-.9-5-2.6l-4.6-6.1c-.7-.9-.5-2.1.4-2.7.8-.6 1.9-.5 2.6.3l1.4 1.6V3.6c0-1.1.8-2 2-2z"
          fill="#fff"
          stroke="#111"
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
        <path
          d="M12 12v4.2M15.8 13.2v3.4M19.5 14.3v2.8"
          stroke="#111"
          strokeWidth={1}
          strokeLinecap="round"
        />
      </>
    ),
  },
  grab: {
    hot: [14, 14],
    body: (
      <>
        <Thumb d="M8.2 21.5 L4 15.8" w={3.6} />
        <Two>
          <rect x={6.6} y={13} width={15} height={13.5} rx={5.5} />
          {finger(6.7, 5.6, 17)}
          {finger(10.5, 3.6, 17)}
          {finger(14.3, 4.3, 17)}
          {finger(18.1, 6.9, 18)}
        </Two>
      </>
    ),
  },
  grabbing: {
    hot: [14, 14],
    body: (
      <>
        <Thumb d="M8.4 19.5 L5.6 15" w={3.4} />
        <Two>
          <rect x={6.6} y={11} width={15} height={14.5} rx={5.5} />
          {finger(6.7, 8.6, 14)}
          {finger(10.5, 7.6, 14)}
          {finger(14.3, 7.9, 14)}
          {finger(18.1, 9.1, 14.5)}
        </Two>
      </>
    ),
  },
};

const glyphOf = (kind: string): Glyph => GLYPHS[kind] ?? GLYPHS["default"]!;

export const Cursor = ({
  states,
  src,
  pose,
}: {
  states: FrameState[];
  src: number;
  pose: Pose;
}) => {
  const s = states[src];
  if (!s) return null;
  // 表示：映し始め・消すときに 10 コマでフェード
  let vis = 0;
  for (let i = 0; i < 10; i++) vis += states[Math.max(0, src - i)]!.visible ? 0.1 : 0;
  if (vis <= 0) return null;
  const glyph = glyphOf(s.kind);
  // クリック（短い押下）の沈み込み：直前 4 コマの平均で滑らかに。掴んでいるときは沈めない
  let press = 0;
  if (s.kind !== "grabbing") {
    for (let i = 0; i < 4; i++) press += states[Math.max(0, src - i)]!.down ? 0.25 : 0;
  }
  // 直近の押した瞬間（掴む操作では輪を出さない）
  let since = -1;
  for (let i = 0; i < RING && src - i > 0; i++) {
    const a = states[src - i]!;
    if (a.down && !states[src - i - 1]!.down) {
      since =
        a.kind === "grab" || a.kind === "grabbing" || states[src]!.kind === "grabbing" ? -1 : i;
      break;
    }
  }
  const ring =
    since >= 0
      ? interpolate(since, [0, RING], [0, 1], { easing: Easing.bezier(0.16, 1, 0.3, 1) })
      : 0;
  const p = project(toOut(s), pose);
  const k = (SIZE / 32) * (1 + 0.4 * (pose.scale - 1));
  return (
    <>
      {since >= 0 && (
        <div
          style={{
            position: "absolute",
            left: p.x,
            top: p.y,
            width: 70 * k * 0.7,
            height: 70 * k * 0.7,
            marginLeft: -24.5 * k,
            marginTop: -24.5 * k,
            borderRadius: "50%",
            border: `${2.5 * k * 0.7}px solid rgba(17,17,17,0.5)`,
            boxShadow: "0 0 0 1.5px rgba(255,255,255,0.7)",
            scale: String(0.3 + ring * 0.7),
            opacity: (1 - ring) * 0.85 * vis,
          }}
        />
      )}
      <svg
        width={32 * k}
        height={32 * k}
        viewBox="0 0 32 32"
        style={{
          position: "absolute",
          left: p.x - glyph.hot[0] * k,
          top: p.y - glyph.hot[1] * k,
          opacity: vis,
          transformOrigin: `${glyph.hot[0] * k}px ${glyph.hot[1] * k}px`,
          scale: String(1 - press * 0.12),
          filter: "drop-shadow(0 2px 2.5px rgba(0,0,0,0.3))",
          overflow: "visible",
        }}
      >
        {glyph.body}
      </svg>
    </>
  );
};
