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
import { BAR, cameraTrack, OUT, VIEW_SCALE, WIN } from "./camera.ts";
import { Cursor } from "./Cursor.tsx";
import { makeEdit } from "./edit.ts";
import { fontFaces, MONO, SANS } from "./fonts.ts";
import type { Take } from "./types.ts";

export type DemoProps = { take: Take | null };

const BG = "#e6e6e3";

export const Demo = ({ take }: DemoProps) => {
  const frame = useCurrentFrame();
  const edit = useMemo(() => (take ? makeEdit(take) : null), [take]);
  const track = useMemo(
    () => (take && edit ? cameraTrack(edit.keys, take.frames.length) : []),
    [take, edit],
  );
  if (!take || !edit) return <AbsoluteFill style={{ background: BG }} />;

  const src = Math.min(edit.start + frame, take.frames.length - 1);
  const cam = track[src]!;
  const file = take.frames[src]!;
  const url = take.states[src]!.url.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const dark = interpolate(src, [edit.dark, edit.dark + 40], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ background: BG, overflow: "hidden" }}>
      <style>{fontFaces}</style>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          transformOrigin: "0 0",
          transform: `translate(${OUT.width / 2 - cam.x * cam.z}px, ${OUT.height / 2 - cam.y * cam.z}px) scale(${cam.z})`,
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
          <UrlBar url={url} dark={dark} />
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
            <Cursor states={take.states} src={src} scale={VIEW_SCALE} />
          </div>
        </div>
      </div>
      <Outro start={edit.outro - edit.start} />
    </AbsoluteFill>
  );
};

/** 枠の上の URL バー。サイトがダークになったら、バーも合わせて暗くする */
const UrlBar = ({ url, dark }: { url: string; dark: number }) => {
  const bg = `rgb(${mix(250, 24, dark)},${mix(250, 24, dark)},${mix(248, 24, dark)})`;
  const fg = `rgb(${mix(70, 190, dark)},${mix(70, 190, dark)},${mix(70, 190, dark)})`;
  const line = `rgba(${dark > 0.5 ? "255,255,255" : "0,0,0"},0.10)`;
  return (
    <div
      style={{
        position: "absolute",
        inset: `0 0 auto 0`,
        height: BAR,
        background: bg,
        borderBottom: `1px solid ${line}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: MONO,
        fontSize: 17,
        letterSpacing: "0.02em",
        color: fg,
      }}
    >
      {url}
    </div>
  );
};

const mix = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);

/** 締め：枠の下に URL を出す */
const Outro = ({ start }: { start: number }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = interpolate(frame, [start, start + 0.7 * fps], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 902,
        textAlign: "center",
        opacity: t,
        translate: `0 ${(1 - t) * 16}px`,
      }}
    >
      <div
        style={{
          fontFamily: SANS,
          fontWeight: 600,
          fontSize: 64,
          letterSpacing: "-0.01em",
          color: "#111",
          lineHeight: 1,
        }}
      >
        9me.dev
      </div>
    </div>
  );
};
