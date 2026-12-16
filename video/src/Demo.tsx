import { useMemo } from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { BAR, cameraTrack, OUT, WIN } from "./camera.ts";
import { Cursor } from "./Cursor.tsx";
import { makeEdit } from "./edit.ts";
import { LOGO_LETTERS, LOGO_VIEWBOX } from "../../src/lib/logo.ts";
import { fontFaces, MONO } from "./fonts.ts";
import type { Take } from "./types.ts";

export type DemoProps = { take: Take | null };

const BG = "#e6e6e3";
/** サイトの文字色（tokens.css の --color-fg・--color-muted） */
const INK = "#0c0c0c";
const MUTED = "#5f5f5f";

export const Demo = ({ take }: DemoProps) => {
  const frame = useCurrentFrame();
  const edit = useMemo(() => (take ? makeEdit(take) : null), [take]);
  const track = useMemo(
    () => (take && edit ? cameraTrack(edit.keys, take.frames.length, take.fps).poses : []),
    [take, edit],
  );
  if (!take || !edit) return <AbsoluteFill style={{ background: BG }} />;

  const shown = edit.end - edit.start;
  if (frame >= shown) return <EndCard from={shown} />;
  const src = Math.min(edit.start + frame, take.frames.length - 1);
  const cam = track[src]!;
  const file = take.frames[src]!;
  const url = take.states[src]!.url.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      <style>{fontFaces}</style>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          transformOrigin: "0 0",
          transform: `translate(${OUT.width / 2 - cam.cx * cam.scale}px, ${OUT.height / 2 - cam.cy * cam.scale}px) scale(${cam.scale})`,
        }}
      >
        <div
          style={{
            position: "absolute",
            left: WIN.x,
            top: WIN.y,
            width: WIN.width,
            height: WIN.height,
            background: "#fff",
            boxShadow:
              "0 40px 90px rgba(0,0,0,0.16), 0 6px 18px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.10)",
          }}
        >
          <UrlBar url={url} />
          <div
            style={{
              position: "absolute",
              left: 0,
              top: BAR,
              width: WIN.width,
              height: WIN.height - BAR,
              overflow: "hidden",
            }}
          >
            <Img
              src={staticFile(`take/frames/${file}`)}
              style={{ width: WIN.width, height: WIN.height - BAR, display: "block" }}
            />
          </div>
        </div>
      </div>
      <Cursor states={take.states} src={src} pose={cam} />
    </AbsoluteFill>
  );
};

/** 枠の上の URL バー */
const UrlBar = ({ url }: { url: string }) => (
  <div
    style={{
      position: "absolute",
      inset: `0 0 auto 0`,
      height: BAR,
      background: "rgb(250,250,248)",
      borderBottom: "1px solid rgba(0,0,0,0.10)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: MONO,
      fontSize: 17,
      letterSpacing: "0.02em",
      color: "rgb(70,70,70)",
    }}
  >
    {url}
  </div>
);

/**
 * 締め：入口の画面と同じ並び（PORTFOLIO／kume のロゴ／Open の位置に 9me.dev）。ロゴはサイトの字形
 * （src/lib/logo.ts）の部品を、入口と同じように散らばった所から組み上げる。弾まず、短く止まる。
 * 最後の場面（白いページ）から切り替える。溶暗は使わない（参考動画の実測、#343）
 */
const EndCard = ({ from }: { from: number }) => {
  const frame = useCurrentFrame() - from;
  const { fps } = useVideoConfig();
  const ease = Easing.bezier(0.2, 0.8, 0.2, 1);
  const k = (start: number, len: number) =>
    interpolate(frame, [start * fps, (start + len) * fps], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: ease,
    });
  const label = k(0.45, 0.5);
  const url = k(0.6, 0.5);
  let n = 0;
  const count = LOGO_LETTERS.reduce((a, l) => a + l.parts.length, 0);
  return (
    <AbsoluteFill
      style={{
        background: "#fff",
        color: INK,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
      }}
    >
      <style>{fontFaces}</style>
      <div
        style={{
          fontFamily: MONO,
          fontSize: 28,
          letterSpacing: "0.5em",
          marginRight: "-0.5em",
          color: MUTED,
          opacity: label,
          translate: `0 ${(1 - label) * 14}px`,
        }}
      >
        PORTFOLIO
      </div>
      <svg
        viewBox={LOGO_VIEWBOX}
        width={900}
        style={{ margin: "44px 0 64px", overflow: "visible" }}
        fill={INK}
        stroke={INK}
        strokeWidth={0.1}
      >
        {LOGO_LETTERS.map((l) => (
          <g key={l.char} transform={`translate(${l.x} 0)`}>
            {l.parts.map((p) => {
              const i = n++;
              // 部品ごとに決まった向き・距離から集まる（乱数は使わず、並び順から決める）
              const t = k(0.04 + (i / count) * 0.32, 0.5);
              const a = i * 2.39996;
              const d = (1 - t) * 3.2;
              return (
                <path
                  key={i}
                  d={p.d}
                  opacity={t}
                  transform={`translate(${Math.cos(a) * d} ${Math.sin(a) * d})`}
                />
              );
            })}
          </g>
        ))}
      </svg>
      <div
        style={{
          fontFamily: MONO,
          fontSize: 34,
          letterSpacing: "0.22em",
          padding: "20px 34px 20px calc(34px + 0.22em)",
          border: `2px solid ${INK}`,
          opacity: url,
          translate: `0 ${(1 - url) * 14}px`,
        }}
      >
        9me.dev
      </div>
    </AbsoluteFill>
  );
};
