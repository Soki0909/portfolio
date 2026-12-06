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
  // 掴めるのは動くときだけ（CSS のカーソルと touch-action もこれで出す）
  root.querySelector<HTMLElement>("[data-guest-body]")?.setAttribute("data-live", "");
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
  let mode: "home" | "rest" | "move" | "held" | "thrown" = "home";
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
  /** スクロールの速さ（px/s、下向きが正）と、最後にスクロールした時刻 */
  let scrollVel = 0;
  let lastScroll = 0;
  /** スクロールの先回り：少し先に画面が来る所で判断する */
  const ahead = () =>
    performance.now() - lastScroll < 200
      ? clamp(scrollVel * 0.55, -innerHeight * 0.45, innerHeight * 0.45)
      : 0;
  /** 画面の中ほど（上下の端に寄りすぎない所）に収まっているか。lead だけ先の画面で見る */
  const inBand = (p: Point, lead = 0) => {
    const v = view();
    const vh = v.bottom - v.top;
    return p.y - h >= v.top + lead + vh * 0.12 && p.y <= v.bottom + lead - vh * 0.16;
  };
  /** 少しでも画面に見えているか */
  const seenAt = (p: Point, lead = 0) => {
    const v = view();
    return p.y - h * 0.5 >= v.top + lead && p.y - h * 0.5 <= v.bottom + lead;
  };
  /** 体が画面の幅からはみ出さない所に収める（はみ出すと横スクロールが出る） */
  const inside = () => {
    const docW = document.documentElement.clientWidth;
    // 回ったり傾いたりしているあいだは、対角の分だけ端から離す
    const m = (mode === "rest" || mode === "home" ? w / 2 : Math.hypot(w, h) / 2) + 2;
    x = clamp(x, m, docW - m);
  };
  const put = () => {
    inside();
    el.style.translate = `${(x - w / 2).toFixed(1)}px ${(y - h).toFixed(1)}px`;
  };
  // 左右に間をあけて書く（相棒が隣に来ても、体がくっつかない）
  const claim = (p: Point) => bus.claims.set(id, { x: p.x, y: p.y, w: w + 24, h });
  /** 次に立ち止まる点。今いる所から近い所を選ぶ（少しばらつかせる）。avoid の近くは選ばない */
  const choose = (pts: Point[], avoid?: Point, anywhere = false) => {
    // 近さは、今の足もとを先の画面の中ほどへ寄せた所から測る（置いていかれた側の端を選ばない）
    const v = view();
    const vh = v.bottom - v.top;
    const lead = ahead();
    const refY = clamp(y, v.top + lead + vh * 0.12 + h, v.bottom + lead - vh * 0.16);
    let best: Point | null = null;
    let bs = Infinity;
    for (const p of pts) {
      if (!anywhere && !inBand(p, ahead())) continue;
      if (onFloor(p)) continue;
      if (avoid && Math.abs(p.x - avoid.x) < w * 2 && Math.abs(p.y - avoid.y) < 4) continue;
      const s = Math.abs(p.x - x) + Math.abs(p.y - refY) * 0.6 + Math.random() * 90;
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
  /** 移る途中で行き先を見直す（画面から外れた）。スマホはそこで跳ぶのをやめ、YouRay は向きを変える */
  let abort = false;
  /** 掴まれている */
  let grabbed = false;
  /** ms のあいだ、0→1 の進みで f を呼ぶ。途中でやめたら false */
  const tween = async (ms: number, f: (t: number) => void) => {
    const s = await frame();
    for (;;) {
      const now = await frame();
      if (abort || grabbed) return false;
      const t = Math.min(1, (now - s) / ms);
      f(t);
      if (t >= 1) return true;
    }
  };
  const squash = (sx: number, sy: number, ms: number) =>
    pose.animate([{ scale: "1 1" }, { scale: `${sx} ${sy}` }, { scale: "1 1" }], {
      duration: ms,
      easing: EASE_OUT,
    });

  /** スマホ：近くへは小刻みに跳ねて、遠くへは回りながら放られるように跳ぶ */
  const phoneMove = async (to: Point): Promise<Point | null> => {
    const x0 = x;
    const y0 = y;
    const dx = to.x - x0;
    const dy = to.y - y0;
    const dir = Math.sign(dx) || 1;
    eyesTo(dir);
    if (Math.abs(dy) < 3 && Math.abs(dx) < 170) {
      const n = Math.max(1, Math.ceil(Math.abs(dx) / 38));
      for (let k = 0; k < n; k++) {
        const ax = x;
        const bx = x0 + (dx * (k + 1)) / n;
        const ok = await tween(150, (t) => {
          x = ax + (bx - ax) * t;
          y = y0 - 4 * 7 * t * (1 - t);
          hop.style.rotate = `${dir * 9 * Math.sin(Math.PI * t)}deg`;
          put();
        });
        if (!ok) return null;
        squash(1.08, 0.9, 120);
      }
      return to;
    }
    const d = Math.hypot(dx, dy);
    // 速く読み進めているときは、かがまずに素早く跳ぶ
    const fast = Math.abs(ahead()) > innerHeight * 0.15;
    const T = clamp(300 + d * 0.35, 340, 700) * (fast ? 0.6 : 1);
    const H = clamp(24 + Math.abs(dx) * 0.1, 24, 90) + Math.max(0, y0 - to.y);
    squash(1.14, 0.8, 160);
    if (!fast) await sleep(70);
    hop.style.transformOrigin = "50px 75px";
    const ok = await tween(T, (t) => {
      x = x0 + dx * t;
      y = y0 + dy * t - 4 * H * t * (1 - t);
      hop.style.rotate = `${dir * 360 * smooth(t)}deg`;
      put();
    });
    if (ok) squash(1.16, 0.82, 240);
    return ok ? to : null;
  };

  /**
   * YouRay：浮いたまま、行き先へふわっと寄っていく（減衰つきのばね。行き過ぎない）。
   * 進むほうへ傾き、すそがなびく（透けるのは CSS の data-moving）。
   * 行き先が画面から外れたら、止まらずに選び直して向きを変える
   */
  const ghostMove = async (to: Point): Promise<Point | null> => {
    let g = to;
    let vx = 0;
    let vy = 0;
    let last = performance.now();
    const t0 = last;
    const K = 26;
    const C = 2 * Math.sqrt(K) * 1.05;
    let wave = 0;
    for (;;) {
      const now = await frame();
      if (grabbed) return null;
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      if (abort) {
        abort = false;
        const n = pickGoal();
        if (n) {
          g = n;
          goal = n;
          claim(n);
        }
      }
      vx += ((g.x - x) * K - vx * C) * dt;
      vy += ((g.y - y) * K - vy * C) * dt;
      x += vx * dt;
      y += vy * dt;
      const sp = Math.hypot(vx, vy);
      wave += dt * 9;
      eyesTo(Math.abs(vx) > 30 ? Math.sign(vx) : 0);
      hop.style.rotate = `${clamp(vx * 0.02, -14, 14).toFixed(1)}deg`;
      pose.style.transform = `skewX(${(clamp(-vx * 0.008, -8, 8) + Math.sin(wave) * Math.min(4, sp * 0.01)).toFixed(1)}deg)`;
      put();
      if (Math.hypot(g.x - x, g.y - y) < 1.5 && sp < 25) return g;
      // 長く追い続けたら、その場でやめて選び直す（行き先へ飛ばない）
      if (now - t0 > 5000) return null;
    }
  };

  /** 画面の外に置いていかれていたら、画面の端のすぐ外から入ってくる（遠回りしない） */
  const warpIn = () => {
    const top = scrollY - 4;
    const bottom = scrollY + innerHeight + h + 4;
    if (y < top) y = top;
    else if (y > bottom) y = bottom;
  };

  let moving: Promise<void> | null = null;
  let goal: Point | null = null;
  const travel = (to: Point) => {
    if (moving) return moving;
    mode = "move";
    el.dataset.moving = "";
    abort = false;
    goal = to;
    claim(to);
    warpIn();
    put();
    moving = (async () => {
      let at: Point | null = null;
      try {
        at = await (ghost ? ghostMove(to) : phoneMove(to));
      } finally {
        const arrived = !!at;
        // 途中で掴まれたら、ぶら下げる支点と揺れはそのまま
        if (!grabbed) {
          hop.style.rotate = "";
          hop.style.transformOrigin = "";
        }
        pose.style.transform = "";
        if (at) {
          x = at.x;
          y = at.y;
        }
        put();
        eyesTo(0);
        delete el.dataset.moving;
        moving = null;
        goal = null;
        lastMove = performance.now();
        if (mode === "move") {
          mode = "rest";
          // 途中でやめたら、今の画面で選び直す。選べずスマホが宙に残ったら、下へ落ちる
          if (!arrived) {
            check(false, true);
            if (mode === "rest" && !ghost) void fling(0, 0, false);
          }
        }
      }
    })();
    return moving;
  };

  /**
   * 立ち止まっていられるか確かめ、だめなら別の点へ移る（画面の外・相棒が来た・足場がずれた）。
   * urgent：スクロールの途中でも、すぐ動く（画面から外れそうなとき）
   */
  let lastMove = 0;
  /** 立ち止まれる点（速く読み進めているときは、先の画面の点も候補にする） */
  const points = () => bus.standable?.(w, h, id, ahead() * 0.6) ?? [];
  /** 移る途中で、画面の中の行き先を選び直す */
  const pickGoal = () => {
    const pts = points();
    return choose(pts) ?? choose(pts, undefined, true);
  };
  const check = (wander = false, urgent = false) => {
    if (mode !== "rest" || !bus.standable) return;
    if (!urgent && performance.now() - lastScroll < 250) return;
    const pts = points();
    const here =
      !onFloor({ x, y }) && pts.some((p) => Math.abs(p.x - x) < 4 && Math.abs(p.y - y) < 3);
    if (here && inBand({ x, y }, ahead()) && !wander) return;
    // 画面の中ほどに点がなければ、見えている所のどこかへ（宙に残らない）
    const to =
      choose(pts, wander ? { x, y } : undefined) ??
      (here || wander ? null : choose(pts, undefined, true));
    if (to && (Math.abs(to.x - x) > 2 || Math.abs(to.y - y) > 2)) void travel(to);
  };
  let checkTimer: number | undefined;
  /** スクロールが止まったら、もう一度見直す（少しばらつかせて、相棒と同時に動かない） */
  const later = (ms: number) => {
    clearTimeout(checkTimer);
    checkTimer = window.setTimeout(() => check(), ms);
  };
  /** スクロールのたび：画面から外れそうなら、止まるのを待たずに移る。行き先が外れたら選び直す */
  let lastY = scrollY;
  let lastUrgent = 0;
  const onScroll = () => {
    const now = performance.now();
    const dt = Math.max(16, now - lastScroll);
    const inst = ((scrollY - lastY) / dt) * 1000;
    scrollVel = now - lastScroll > 250 ? inst : scrollVel * 0.6 + inst * 0.4;
    lastY = scrollY;
    lastScroll = now;
    // 測り直しは DOM 全体を読むので、間を 120ms あける
    if (now - lastUrgent > 120) {
      if (mode === "move" && goal && !seenAt(goal, ahead())) {
        lastUrgent = now;
        abort = true;
      } else if (mode === "rest" && !inBand({ x, y }, ahead())) {
        lastUrgent = now;
        check(false, true);
      }
    }
    later(320 + Math.random() * 400);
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
    addEventListener("scroll", onScroll, { passive: true });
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
      if (!joined && bus.standable) {
        bus.listeners.delete(ready);
        join();
      }
    };
    bus.listeners.add(ready);
    // 相棒がまだ出ていなくても（スマホでは隠れて始まる）、測れるようになったら動き出す
    const until = performance.now() + 15000;
    const poll = window.setInterval(() => {
      ready();
      if (joined || performance.now() > until) clearInterval(poll);
    }, 300);
    ready();
  }

  /* ---------- 押されたとき ---------- */
  const poke = () => {
    void speak(pick(lines.poke) ?? "");
    if (mode === "move" || mode === "thrown") return;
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
  };

  /* ---------- 掴む・投げる（相棒と同じ操作：押したまま待つか、動かすと掴む） ---------- */
  const svg = el.querySelector("svg")!;
  let press: { id: number; x0: number; y0: number; timer: number } | null = null;
  let holdAt = { cx: 0, cy: 0 };
  let hist: [number, number, number][] = [];
  const grab = () => {
    if (grabbed) return;
    // 床にいるうちに掴まれたら、そのまま床を離れる
    if (!joined) {
      join();
      // 床から上の層へ移すと捕まえていたポインターが外れるので、掴み直す
      if (press)
        try {
          svg.setPointerCapture(press.id);
        } catch {}
    }
    grabbed = true;
    abort = true;
    mode = "held";
    delete el.dataset.moving;
    bus.claims.delete(id);
    el.dataset.held = "";
    void speak(pick(lines.grab) ?? "");
    // 頭の近くをつまんで、ぶら下げる
    hop.style.transformOrigin = ghost ? "60px 8px" : "50px 4px";
    const hang = h * (ghost ? 0.75 : 0.92);
    void (async () => {
      let last = performance.now();
      let swing = 0;
      while (grabbed) {
        const now = await frame();
        if (!grabbed) break;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const tx = holdAt.cx + scrollX;
        const ty = holdAt.cy + scrollY + hang;
        const k = 1 - Math.exp(-dt * 18);
        const px = x;
        x += (tx - x) * k;
        y += (ty - y) * k;
        // 運ばれる向きと逆へ揺れる
        const target = clamp(-((x - px) / Math.max(dt, 0.001)) * 0.03, -28, 28);
        swing += (target - swing) * (1 - Math.exp(-dt * 10));
        hop.style.rotate = `${swing.toFixed(1)}deg`;
        put();
      }
    })();
  };

  /** スマホ：回りながら落ちて、下の足場に着地する */
  const phoneThrow = async (vx: number, vy: number): Promise<boolean> => {
    const span = () => bus.spans?.(y - innerHeight * 1.5, y + innerHeight * 2, w, h, id) ?? [];
    // ページを伸ばさない（層の位置もスクロールできる範囲に入る）
    const maxY = document.documentElement.scrollHeight - 1;
    let spans = span();
    let range = y + innerHeight * 2;
    let last = performance.now();
    const t0 = last;
    let spin = 0;
    const dir = Math.sign(vx) || 1;
    hop.style.transformOrigin = "50px 75px";
    for (;;) {
      const now = await frame();
      if (grabbed) return false;
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const py = y;
      vy += 2600 * dt;
      vx *= Math.exp(-dt * 1.2);
      x += vx * dt;
      y = Math.min(y + vy * dt, maxY);
      const docW = document.documentElement.clientWidth;
      if ((x < w / 2 + 2 && vx < 0) || (x > docW - w / 2 - 2 && vx > 0)) vx = 0;
      spin += (vx * 0.9 + dir * 160) * dt;
      hop.style.rotate = `${spin.toFixed(1)}deg`;
      put();
      if (vy > 0) {
        let land: number | null = null;
        for (const s of spans)
          if (py <= s.y && y >= s.y && x >= s.x1 + w / 2 && x <= s.x2 - w / 2)
            land = land === null ? s.y : Math.min(land, s.y);
        if (land !== null) {
          y = land;
          break;
        }
      }
      if (y > range - innerHeight * 0.5) {
        spans = span();
        range = y + innerHeight * 2;
      }
      // 下に何もない：あきらめて、画面の中の点へ移り直す
      if (now - t0 > 4000 || y >= maxY) {
        hop.style.rotate = "";
        return false;
      }
    }
    put();
    const r = ((((spin % 360) + 540) % 360) - 180).toFixed(1);
    hop.style.rotate = "";
    hop.animate([{ rotate: `${r}deg` }, { rotate: "0deg" }], { duration: 200, easing: EASE_OUT });
    squash(1.2, 0.78, 260);
    return true;
  };

  /** YouRay：投げられた勢いのまま漂って、ゆっくり止まる（落ちない） */
  const ghostThrow = async (vx: number, vy: number): Promise<boolean> => {
    let last = performance.now();
    const t0 = last;
    for (;;) {
      const now = await frame();
      if (grabbed) return false;
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      vx *= Math.exp(-dt * 2.4);
      vy *= Math.exp(-dt * 2.4);
      x += vx * dt;
      y += vy * dt;
      const docW = document.documentElement.clientWidth;
      if ((x < w / 2 + 2 && vx < 0) || (x > docW - w / 2 - 2 && vx > 0)) vx = 0;
      hop.style.rotate = `${clamp(vx * 0.03, -24, 24).toFixed(1)}deg`;
      pose.style.transform = `skewX(${clamp(-vx * 0.012, -10, 10).toFixed(1)}deg)`;
      put();
      if (Math.hypot(vx, vy) < 40 || now - t0 > 1600) break;
    }
    hop.style.rotate = "";
    pose.style.transform = "";
    return true;
  };

  /** 勢い (vx, vy) で放る。スマホは落ちて着地、YouRay は漂う。talk：止まったら一言 */
  const fling = async (vx: number, vy: number, talk = true) => {
    mode = "thrown";
    el.dataset.moving = "";
    let ok = false;
    try {
      ok = await (ghost ? ghostThrow(vx, vy) : phoneThrow(vx, vy));
    } finally {
      if (mode === "thrown") {
        hop.style.transformOrigin = "";
        hop.style.rotate = "";
        delete el.dataset.moving;
        mode = "rest";
        lastMove = performance.now();
        claim({ x, y });
      }
    }
    if (mode !== "rest") return;
    if (ok && talk) void speak(pick(lines.drop) ?? "");
    // 落ち着いたら、近くの立ち止まる点へ（着地できなかった・YouRay は宙にいるので、早めに）
    window.setTimeout(() => check(false, true), ok && !ghost ? 900 : 400);
  };

  const release = async () => {
    if (!grabbed) return;
    // 直近 0.1 秒の動きから、投げる勢いを決める
    const now = performance.now();
    const recent = hist.filter(([t]) => now - t < 110);
    let vx = 0;
    let vy = 0;
    if (recent.length >= 2) {
      const [t0, x0, y0] = recent[0]!;
      const [t1, x1, y1] = recent[recent.length - 1]!;
      const dt = Math.max(0.016, (t1 - t0) / 1000);
      vx = clamp((x1 - x0) / dt, -1600, 1600);
      vy = clamp((y1 - y0) / dt, -1600, 1600);
    }
    grabbed = false;
    hist = [];
    delete el.dataset.held;
    hop.style.rotate = "";
    hop.style.transformOrigin = "";
    await fling(vx, vy);
  };

  svg.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (press || grabbed) return;
    try {
      svg.setPointerCapture(e.pointerId);
    } catch {}
    holdAt = { cx: e.clientX, cy: e.clientY };
    hist = [[performance.now(), e.clientX, e.clientY]];
    press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, timer: window.setTimeout(grab, 320) };
  });
  svg.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    holdAt = { cx: e.clientX, cy: e.clientY };
    hist.push([performance.now(), e.clientX, e.clientY]);
    if (hist.length > 12) hist.shift();
    if (!grabbed && Math.hypot(e.clientX - press.x0, e.clientY - press.y0) > 6) grab();
  });
  const endPress = (e: PointerEvent, cancel = false) => {
    if (!press || e.pointerId !== press.id) return;
    clearTimeout(press.timer);
    press = null;
    if (grabbed) void release();
    else if (!cancel) poke();
  };
  svg.addEventListener("pointerup", (e) => endPress(e));
  // 捕まえ損ねても、放したら必ず終わる
  addEventListener("pointerup", (e) => endPress(e));
  addEventListener("pointercancel", (e) => endPress(e, true));
  svg.addEventListener("pointercancel", (e) => endPress(e, true));
  svg.addEventListener("lostpointercapture", (e) => {
    // 床から上の層へ移したときにも外れる。押したままなら、掴み直す
    if (press && e.pointerId === press.id && e.buttons !== 0)
      try {
        svg.setPointerCapture(e.pointerId);
        if (svg.hasPointerCapture(e.pointerId)) return;
      } catch {}
    endPress(e, true);
  });
}
