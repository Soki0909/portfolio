import { Composition, staticFile } from "remotion";
import { makeEdit } from "./edit.ts";
import { Demo, type DemoProps } from "./Demo.tsx";
import type { Take } from "./types.ts";

export const Root = () => (
  <Composition
    id="Demo"
    component={Demo}
    width={1920}
    height={1080}
    fps={60}
    durationInFrames={60}
    defaultProps={{ take: null } as DemoProps}
    calculateMetadata={async () => {
      // 収録（pnpm record）が書いた take.json から長さを決める
      const take = (await (await fetch(staticFile("take/take.json"))).json()) as Take;
      const edit = makeEdit(take);
      return { durationInFrames: edit.end - edit.start + edit.outro, props: { take } };
    }}
  />
);
