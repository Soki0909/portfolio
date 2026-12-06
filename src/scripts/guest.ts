/**
 * 作品のキャラクター（components/PageGuest.astro）の振る舞い。
 * - 床に立ってまばたきする。押すと一言
 * - 相棒（scripts/companion.ts）が床まで会いに来たら、data/companion.ts の meet を演じて床を離れる。
 *   以後は相棒とは別に、画面の中の立ち止まれる点（相棒に測ってもらう。scripts/buddy-bus.ts）を自分で選んで移る。
 *   選んだ点は bus.claims に書き、相棒はそこに立ち止まらない。相棒が近くに来たり、画面の外へ外れたりしたら、別の点へ移る
 * - 移り方はキャラクターに合わせる
 *   - スマホ（recooplay）：近くへは小刻みに跳ねて進み、遠くへは回りながら放られるように跳ぶ
 *   - YouRay（screact）：浮いたまま、弧を描いてふわっと滑る。移るあいだは少し透けて、物をすり抜ける
 * - 相棒とキャラクターがどちらも画面に見えて止まっているあいだ、間をあけて talks を掛け合う
 * - 床を離れたことは同じタブのあいだ覚えておき、また来たときは最初から動き回る
 * 動きを減らす設定では何もしない（床に立っているだけ）。
 */
import type { GuestLine, GuestLines } from "../data/companion";
import { buddyBus } from "./buddy-bus";

// tokens.css の --ease-* と同じ曲線
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
/** 一字を出す間隔と、吹き出しを出しておく時間（相棒と同じ） */
const TYPE_MS = 55;
const showMs = (text: string) => 1900 + [...text].length * 150;

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** 0→1 を、ゆっくり始まりゆっくり終わる曲線に（--ease-in-out に近い） */
const smooth = (t: number) => t * t * (3 - 2 * t);

interface Point {
  x: number;
  y: number;
}

export function initGuest() {
  const root = document.querySelector<HTMLElement>("[data-guest]");
  const json = document.getElementById("guest-lines");
  const el = root?.querySelector<HTMLElement>("[data-guest-body]");
  if (!root || !json || !el) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let lines: GuestLines & { kind: string };
  try {
    lines = JSON.parse(json.textContent ?? "") as GuestLines & { kind: string };
  } catch {
    return;
  }
  const kind = lines.kind;
  const ghost = kind === "screact";
  const id = `guest-${kind}`;
  const JOINED = `kume-guest-${kind}-joined`;
  const TALK = `kume-guest-${kind}-talk`;
  const bus = buddyBus();

  const say = el.querySelector<HTMLElement>("[data-guest-say]")!;
  const hop = el.querySelector<SVGGElement>("[data-guest-hop]")!;
  const pose = el.querySelector<SVGGElement>("[data-guest-pose]")!;
  const look = el.querySelector<SVGGElement>("[data-guest-look]")!;
  const eyes = el.querySelector<SVGGElement>("[data-guest-eyes]")!;
  /** 目のずれ（SVG の座標） */
  const LOOK = ghost ? 5 : 6;

  /** 足もとの中心（文書座標）と体の大きさ */
  let x = 0;
  let y = 0;
  let w = 0;
  let h = 0;
  let mode: "home" | "rest" | "move" = "home";
  let talking = false;

  /* ---------- 目・表情 ---------- */
  const blink = () => {
    eyes.animate(
      [
        { scale: "1 1" },
        { scale: "1 0.12", offset: 0.4 },
        { scale: "1 0.12", offset: 0.6 },
        { scale: "1 1" },
      ],
      { duration: 220, easing: EASE_IO },
    );
    window.setTimeout(blink, 2600 + Math.random() * 4200);
  };
  window.setTimeout(blink, 900 + Math.random() * 1500);
  const eyesTo = (dx: number) => {
    look.style.translate = `${dx * LOOK}px 0`;
  };
  const screenX = () => {
    const r = el.getBoundingClientRect();
    return r.left + r.width / 2;
  };
  const lookAtBuddy = () => {
    const p = bus.pos;
    if (p && mode !== "move") eyesTo(Math.sign(p.x - (mode === "home" ? screenX() + scrollX : x)));
  };
  const happy = (ms = 1000) => {
    el.dataset.expr = "happy";
    window.setTimeout(() => delete el.dataset.expr, ms);
  };

  /* ---------- 喋る ---------- */
  let sayTimer: number | undefined;
  let typeTimer: number | undefined;
  const place = () => {
    const sw = say.offsetWidth;
    const vw = document.documentElement.clientWidth;
    const left = screenX() - sw / 2;
    const room = sw / 2 - 12;
    const shift = left < 8 ? 8 - left : left + sw > vw - 8 ? vw - 8 - (left + sw) : 0;
    say.style.setProperty("--say-shift", `${clamp(shift, -room, room).toFixed(1)}px`);
  };
  const hush = () => {
    clearTimeout(sayTimer);
    clearInterval(typeTimer);
    say.classList.remove("is-on");
  };
  /** 一字ずつ出す。出し終えるまで待つ */
  const speak = async (text: string) => {
    document.dispatchEvent(new CustomEvent("kume:buddy-hush"));
    const chars = [...text];
    say.style.width = "";
    say.textContent = text;
    say.style.width = `${say.offsetWidth}px`;
    place();
    say.textContent = "";
    say.classList.add("is-on");
    pose.animate([{ scale: "1 1" }, { scale: "1.06 0.92", offset: 0.35 }, { scale: "1 1" }], {
      duration: 420,
      easing: EASE_IO,
    });
    eyesTo(0);
    let n = 0;
    clearInterval(typeTimer);
    typeTimer = window.setInterval(() => {
      say.textContent = chars.slice(0, ++n).join("");
      if (n >= chars.length) clearInterval(typeTimer);
    }, TYPE_MS);
    clearTimeout(sayTimer);
    sayTimer = window.setTimeout(() => {
      hush();
      if (Math.random() < 0.4) happy();
    }, showMs(text));
    await sleep(chars.length * TYPE_MS + 700);
  };
  /** 相棒に頼む。言えなかったら（掴まれている・いない）false */
  const buddySpeak = async (text: string) => {
    const at = mode === "home" ? screenX() + scrollX : x;
    const detail: { text: string; at: number; said?: boolean } = { text, at };
    hush();
    document.dispatchEvent(new CustomEvent("kume:buddy-say", { detail }));
    if (!detail.said) return false;
    lookAtBuddy();
    await sleep([...text].length * TYPE_MS + 900);
    return true;
  };
  const perform = async (talk: GuestLine[], keep: () => boolean) => {
    talking = true;
    try {
      for (const [who, text] of talk) {
        if (!keep()) return;
        if (who === "buddy") {
          if (!(await buddySpeak(text))) await sleep(400);
        } else await speak(text);
      }
    } finally {
      talking = false;
    }
  };

  /* ---------- 立ち止まる点 ---------- */
  const view = () => {
    const head = document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0;
    const top = scrollY + Math.max(0, head);
    return { top, bottom: scrollY + innerHeight };
  };
  /** 画面の中ほど（上下の端に寄りすぎない所）に収まっているか */
  const inBand = (p: Point) => {
    const v = view();
    const vh = v.bottom - v.top;
    return p.y - h >= v.top + vh * 0.12 && p.y <= v.bottom - vh * 0.16;
  };
  /** 体が画面の幅からはみ出さない所に収める（はみ出すと横スクロールが出る） */
  const inside = () => {
    const docW = document.documentElement.clientWidth;
    x = clamp(x, w / 2 + 2, docW - w / 2 - 2);
  };
  const put = () => {
    inside();
    el.style.translate = `${(x - w / 2).toFixed(1)}px ${(y - h).toFixed(1)}px`;
  };
  // 左右に間をあけて書く（相棒が隣に来ても、体がくっつかない）
  const claim = (p: Point) => bus.claims.set(id, { x: p.x, y: p.y, w: w + 24, h });
  /** 次に立ち止まる点。今いる所から近い所を選ぶ（少しばらつかせる）。avoid の近くは選ばない */
  const choose = (pts: Point[], avoid?: Point, anywhere = false) => {
    let best: Point | null = null;
    let bs = Infinity;
    for (const p of pts) {
      if (!anywhere && !inBand(p)) continue;
      if (onFloor(p)) continue;
      if (avoid && Math.abs(p.x - avoid.x) < w * 2 && Math.abs(p.y - avoid.y) < 4) continue;
      const s = Math.abs(p.x - x) + Math.abs(p.y - y) * 0.6 + Math.random() * 90;
      if (s < bs) {
        bs = s;
        best = p;
      }
    }
    return best;
  };

  /** 離れた床の上か（床の線が消えるまでは足場に数えられるが、戻らない） */
  let floorAt: { y: number; x1: number; x2: number } | null = null;
  const onFloor = (p: Point) =>
    !!floorAt && Math.abs(p.y - floorAt.y) < 4 && p.x > floorAt.x1 - 4 && p.x < floorAt.x2 + 4;

  /* ---------- 移る ---------- */
  /** ms のあいだ、0→1 の進みで f を呼ぶ */
  const tween = async (ms: number, f: (t: number) => void) => {
    const s = await frame();
    for (;;) {
      const t = Math.min(1, ((await frame()) - s) / ms);
      f(t);
      if (t >= 1) break;
    }
  };
  const squash = (sx: number, sy: number, ms: number) =>
    pose.animate([{ scale: "1 1" }, { scale: `${sx} ${sy}` }, { scale: "1 1" }], {
      duration: ms,
      easing: EASE_OUT,
    });

  /** スマホ：近くへは小刻みに跳ねて、遠くへは回りながら放られるように跳ぶ */
  const phoneMove = async (to: Point) => {
    const x0 = x;
    const y0 = y;
    const dx = to.x - x0;
    const dy = to.y - y0;
    const dir = Math.sign(dx) || 1;
    eyesTo(dir);
    if (Math.abs(dy) < 3 && Math.abs(dx) < 170) {
      const n = Math.max(1, Math.ceil(Math.abs(dx) / 34));
      for (let k = 0; k < n; k++) {
        const ax = x;
        const bx = x0 + (dx * (k + 1)) / n;
        await tween(210, (t) => {
          x = ax + (bx - ax) * t;
          y = y0 - 4 * 7 * t * (1 - t);
          hop.style.rotate = `${dir * 9 * Math.sin(Math.PI * t)}deg`;
          put();
        });
        squash(1.08, 0.9, 140);
      }
      hop.style.rotate = "";
      return;
    }
    const d = Math.hypot(dx, dy);
    const T = clamp(440 + d * 0.5, 480, 980);
    const H = clamp(28 + Math.abs(dx) * 0.12, 28, 110) + Math.max(0, y0 - to.y);
    squash(1.14, 0.8, 200);
    await sleep(110);
    hop.style.transformOrigin = "50px 75px";
    await tween(T, (t) => {
      x = x0 + dx * t;
      y = y0 + dy * t - 4 * H * t * (1 - t);
      hop.style.rotate = `${dir * 360 * smooth(t)}deg`;
      put();
    });
    hop.style.rotate = "";
    hop.style.transformOrigin = "";
    squash(1.16, 0.82, 260);
  };

  /** YouRay：浮いたまま弧を描いて滑る。進むほうへ傾き、すそがなびき、少し透ける */
  const ghostMove = async (to: Point) => {
    const x0 = x;
    const y0 = y;
    const dx = to.x - x0;
    const dy = to.y - y0;
    const dir = Math.sign(dx) || 1;
    const d = Math.hypot(dx, dy);
    const T = clamp(650 + d * 0.9, 750, 1700);
    const A = 18 + d * 0.08;
    eyesTo(dir);
    el.animate([{ opacity: 1 }, { opacity: 0.62 }], { duration: 260, fill: "forwards" });
    await tween(T, (t) => {
      const e = smooth(t);
      // 3 次ベジェ：出発点から少し浮き上がり、行き先の上から降りる
      const u = 1 - e;
      const c1 = { x: x0 + dx * 0.3, y: y0 - A };
      const c2 = { x: x0 + dx * 0.7, y: to.y - A };
      x = u * u * u * x0 + 3 * u * u * e * c1.x + 3 * u * e * e * c2.x + e * e * e * to.x;
      y = u * u * u * y0 + 3 * u * u * e * c1.y + 3 * u * e * e * c2.y + e * e * e * to.y;
      const lean = Math.sin(Math.PI * t);
      hop.style.rotate = `${dir * 12 * lean}deg`;
      pose.style.transform = `skewX(${-dir * 10 * lean * Math.cos(t * Math.PI * 6) * 0.6}deg)`;
      put();
    });
    hop.style.rotate = "";
    pose.style.transform = "";
    el.animate([{ opacity: 0.62 }, { opacity: 1 }], { duration: 320, fill: "forwards" });
  };

  let moving: Promise<void> | null = null;
  const travel = (to: Point) => {
    if (moving) return moving;
    mode = "move";
    el.dataset.moving = "";
    claim(to);
    moving = (async () => {
      try {
        await (ghost ? ghostMove(to) : phoneMove(to));
      } finally {
        x = to.x;
        y = to.y;
        put();
        eyesTo(0);
        mode = "rest";
        delete el.dataset.moving;
        moving = null;
        lastMove = performance.now();
      }
    })();
    return moving;
  };

  /** 立ち止まっていられるか確かめ、だめなら別の点へ移る（画面の外・相棒が来た・足場がずれた） */
  let lastMove = 0;
  let lastScroll = 0;
  const check = (wander = false) => {
    if (mode !== "rest" || !bus.standable) return;
    // スクロールの途中では動かない（止まってから一度だけ移る）
    if (performance.now() - lastScroll < 250) return;
    const pts = bus.standable(w, h, id);
    const here =
      !onFloor({ x, y }) && pts.some((p) => Math.abs(p.x - x) < 4 && Math.abs(p.y - y) < 3);
    if (here && inBand({ x, y }) && !wander) return;
    // 画面の中ほどに点がなければ、見えている所のどこかへ（宙に残らない）
    const to =
      choose(pts, wander ? { x, y } : undefined) ??
      (here || wander ? null : choose(pts, undefined, true));
    if (to && (Math.abs(to.x - x) > 2 || Math.abs(to.y - y) > 2)) void travel(to);
  };
  let checkTimer: number | undefined;
  /** 相棒とは別の間合いで動き出す（スクロールが止まってから、少しばらつかせて） */
  const later = (ms: number) => {
    clearTimeout(checkTimer);
    checkTimer = window.setTimeout(() => check(), ms);
  };

  /* ---------- 床を離れる ---------- */
  let joined = false;
  const join = () => {
    if (joined) return;
    joined = true;
    try {
      sessionStorage.setItem(JOINED, "1");
    } catch {}
    const r = el.getBoundingClientRect();
    w = r.width;
    h = r.height;
    x = r.left + w / 2 + scrollX;
    y = r.bottom + scrollY;
    const layer = document.createElement("div");
    layer.dataset.guestLayer = "";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
    // 床の大きさは変えない（下の文章が動かないように）
    const fr = root.getBoundingClientRect();
    root.style.width = `${fr.width}px`;
    root.style.height = `${fr.height}px`;
    // 床の線は、会いに来た相棒が床を降りてから消す（乗ったまま消すと、相棒が下まで落ちる）
    const fy = fr.bottom + scrollY;
    const fx1 = fr.left + scrollX;
    const fx2 = fr.right + scrollX;
    floorAt = { y: fy, x1: fx1, x2: fx2 };
    const leave = () => {
      const p = bus.pos;
      if (p && Math.abs(p.y - fy) < 4 && p.x > fx1 - 4 && p.x < fx2 + 4) return;
      bus.listeners.delete(leave);
      root.dataset.joined = "";
    };
    bus.listeners.add(leave);
    leave();
    el.dataset.away = "";
    layer.append(el);
    put();
    mode = "rest";
    claim({ x, y });
    // 床は足場でなくなったので、すぐ次の点へ
    window.setTimeout(() => check(), 200);
    addEventListener(
      "scroll",
      () => {
        lastScroll = performance.now();
        later(320 + Math.random() * 520);
      },
      { passive: true },
    );
    addEventListener("resize", () => {
      put();
      later(200);
    });
    // 足場のずれ・相棒の接近を見張る。ときどき近くの別の点へ気ままに移る
    window.setInterval(() => {
      if (!document.hidden) check();
    }, 1500);
    const roam = () => {
      window.setTimeout(
        () => {
          if (!document.hidden && !talking && performance.now() - lastMove > 6000) check(true);
          roam();
        },
        9000 + Math.random() * 9000,
      );
    };
    roam();
    void chat();
  };

  /* ---------- 掛け合い ---------- */
  let next = 0;
  try {
    next = Number(sessionStorage.getItem(TALK) ?? 0) % lines.talks.length || 0;
  } catch {}
  /** 相棒とキャラクターがどちらも画面に見えて止まっているあいだ、間をあけて掛け合う */
  const chat = async () => {
    await sleep(3000);
    for (;;) {
      const v = view();
      const p = bus.pos;
      const still = () =>
        mode === "rest" && !!bus.pos && performance.now() - bus.pos.t > 800 && !document.hidden;
      const seen = (q: Point) => q.y - h > v.top && q.y < v.bottom;
      if (still() && p && seen(p) && seen({ x, y })) {
        const talk = lines.talks[next] ?? [];
        next = (next + 1) % lines.talks.length;
        try {
          sessionStorage.setItem(TALK, String(next));
        } catch {}
        await perform(talk, still);
        await sleep(9000 + Math.random() * 7000);
      } else await sleep(900);
    }
  };

  /** 会いに来た相棒と掛け合って、床を離れる */
  let meeting = false;
  document.addEventListener("kume:buddy-meet", async () => {
    if (joined || meeting) return;
    meeting = true;
    await sleep(600);
    await perform(lines.meet, () => true);
    await sleep(400);
    happy(1200);
    await sleep(800);
    join();
  });
  // 前に床を離れていれば、相棒が測れるようになったらすぐに動き回る
  let before = false;
  try {
    before = sessionStorage.getItem(JOINED) === "1";
  } catch {}
  if (before) {
    const ready = () => {
      if (!joined && bus.standable && bus.pos) {
        bus.listeners.delete(ready);
        join();
      }
    };
    bus.listeners.add(ready);
    ready();
  }

  /* ---------- 押されたとき ---------- */
  el.addEventListener("click", () => {
    void speak(pick(lines.poke) ?? "");
    if (mode === "move") return;
    if (ghost)
      pose.animate([{ rotate: "0deg" }, { rotate: "-10deg" }, { rotate: "0deg" }], {
        duration: 700,
        easing: EASE_IO,
      });
    else
      hop.animate(
        [
          { translate: "0 0", easing: EASE_OUT },
          { translate: "0 -9px", offset: 0.45, easing: "cubic-bezier(0.55, 0, 0.75, 0.05)" },
          { translate: "0 0" },
        ],
        { duration: 380 },
      );
  });
}
