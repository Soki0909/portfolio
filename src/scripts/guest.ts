/**
 * 作品のキャラクター（components/PageGuest.astro）の振る舞い。キャラクターはその作品の案内役。
 * - 相棒と同じく、ページに入った時点から画面の中にいる（ページの上の層。床は JS なし・動きを減らす設定のときだけ）。
 *   同じタブで初めて会ったときは、自己紹介と作品の紹介（data/companion.ts の hello）をする。まばたきし、押すと一言
 * - 相棒とは別に、画面の中の立ち止まれる点（相棒に測ってもらう。scripts/buddy-bus.ts）を自分で選んで移る。
 *   選んだ点は bus.claims に書き、相棒はそこに立ち止まらない。画面の外へ外れそうなら、止まるのを待たずに別の点へ移る
 * - 案内：読み進めている場所（guide のキー）の近くの点を選び、初めてその場所に来たら一言で案内する
 * - 移り方はキャラクターに合わせる
 *   - スマホ（recooplay）：近くへは小刻みに跳ねて進み、遠くへは進むほうへ少し傾いてひと跳びで移る
 *   - YouRay（screact）：浮いたまま、ふわっと滑る。移るあいだは少し透けて、物をすり抜ける
 * - 相棒と同じく、掴んで運び、投げられる
 * 動きを減らす設定では何もしない（画像の下の床に立っているだけ）。
 */
import type { GuestLines } from "../data/companion";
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
  const HELLO = `kume-guest-${kind}-hello`;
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
    // 話しながら動いても、吹き出しが画面の横からはみ出さない（はみ出すと横スクロールが出る）
    if (say.classList.contains("is-on")) place();
  };
  // 左右に間をあけて書く（相棒が隣に来ても、体がくっつかない）
  const claim = (p: Point) => bus.claims.set(id, { x: p.x, y: p.y, w: w + 24, h });
  /** 案内している場所の上端（文書座標）。立ち止まる点はその近くから選ぶ */
  let focusY: number | null = null;
  /** 次に立ち止まる点。今いる所（案内しているときはその場所）から近い所を選ぶ（少しばらつかせる）。avoid の近くは選ばない */
  const choose = (pts: Point[], avoid?: Point, anywhere = false) => {
    // 近さは、今の足もと（案内している場所）を先の画面の中ほどへ寄せた所から測る（置いていかれた側の端を選ばない）
    const v = view();
    const vh = v.bottom - v.top;
    const lead = ahead();
    const refY = clamp(focusY ?? y, v.top + lead + vh * 0.12 + h, v.bottom + lead - vh * 0.16);
    let best: Point | null = null;
    let bs = Infinity;
    for (const p of pts) {
      if (!anywhere && !inBand(p, ahead())) continue;
      if (avoid && Math.abs(p.x - avoid.x) < w * 2 && Math.abs(p.y - avoid.y) < 4) continue;
      const s = Math.abs(p.x - x) + Math.abs(p.y - refY) * 0.6 + Math.random() * 90;
      if (s < bs) {
        bs = s;
        best = p;
      }
    }
    return best;
  };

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

  /** スマホ：近くへは小刻みに跳ねて、遠くへは進むほうへ少し傾いてひと跳びで移る（回らない） */
  const phoneMove = async (to: Point): Promise<Point | null> => {
    const x0 = x;
    const y0 = y;
    const dx = to.x - x0;
    const dy = to.y - y0;
    const dir = Math.sign(dx) || 1;
    eyesTo(dir);
    if (Math.abs(dy) < 3 && Math.abs(dx) < 170) {
      const n = Math.max(1, Math.ceil(Math.abs(dx) / 30));
      for (let k = 0; k < n; k++) {
        const ax = x;
        const bx = x0 + (dx * (k + 1)) / n;
        const ok = await tween(250, (t) => {
          x = ax + (bx - ax) * t;
          y = y0 - 4 * 5 * t * (1 - t);
          hop.style.rotate = `${dir * 5 * Math.sin(Math.PI * t)}deg`;
          put();
        });
        if (!ok) return null;
        squash(1.05, 0.94, 140);
      }
      return to;
    }
    const d = Math.hypot(dx, dy);
    // 速く読み進めているときは、かがむ間を省いて少し速く跳ぶ
    const fast = Math.abs(ahead()) > innerHeight * 0.15;
    const T = clamp(480 + d * 0.5, 560, 1000) * (fast ? 0.65 : 1);
    const H = clamp(16 + Math.abs(dx) * 0.06, 16, 50) + Math.max(0, y0 - to.y);
    squash(1.08, 0.88, 220);
    if (!fast) await sleep(150);
    const ok = await tween(T, (t) => {
      x = x0 + dx * t;
      y = y0 + dy * t - 4 * H * t * (1 - t);
      hop.style.rotate = `${dir * 8 * Math.sin(Math.PI * t)}deg`;
      put();
    });
    if (ok) squash(1.1, 0.9, 260);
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
    const here = pts.some((p) => Math.abs(p.x - x) < 4 && Math.abs(p.y - y) < 3);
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
    checkTimer = window.setTimeout(() => {
      check();
      void guide();
    }, ms);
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

  /* ---------- 現れる ---------- */
  let joined = false;
  let layer: HTMLElement | null = null;
  /**
   * ページの上の層に移り、画面の中の立ち止まれる点に現れる（相棒と同じく、ページに入った時点からいる）。
   * 点がまだ測れなければ false（あとでもう一度）
   */
  const join = () => {
    if (joined) return true;
    if (!bus.standable) return false;
    if (!layer) {
      layer = document.createElement("div");
      layer.dataset.guestLayer = "";
      layer.setAttribute("aria-hidden", "true");
      document.body.append(layer);
      el.dataset.away = "";
      el.style.visibility = "hidden";
      layer.append(el);
      const r = el.getBoundingClientRect();
      w = r.width;
      h = r.height;
    }
    // 読んでいる場所の近く（なければ画面の中ほどの右寄り）から選ぶ
    x = document.documentElement.clientWidth * 0.7;
    y = scrollY + innerHeight * 0.55;
    const p = reading();
    focusY = p ? p.at.getBoundingClientRect().top + scrollY : null;
    const pts = points();
    const at = choose(pts) ?? choose(pts, undefined, true);
    if (!at) return false;
    joined = true;
    x = at.x;
    y = at.y;
    put();
    el.style.visibility = "";
    mode = "rest";
    lastMove = performance.now();
    claim(at);
    // その場にふわっと現れる
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: EASE_OUT });
    pose.animate([{ scale: "0.7 0.7" }, { scale: "1 1" }], { duration: 500, easing: EASE_OUT });
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", () => {
      put();
      later(200);
    });
    // 足場のずれ・相棒の接近を見張る。ときどき近くの別の点へ気ままに移る
    window.setInterval(() => {
      if (document.hidden) return;
      check();
      void guide();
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
    void greet();
    return true;
  };

  /* ---------- 案内 ---------- */
  const places = Object.entries(lines.guide).flatMap(([key, text]) => {
    const at =
      document.getElementById(key) ?? document.querySelector<HTMLElement>(`[data-spot="${key}"]`);
    return at ? [{ key, text, at }] : [];
  });
  const told = new Set<string>();
  const heads = [...document.querySelectorAll<HTMLElement>("main h2")];
  /** 場所の範囲（画面の座標）。見出しなら、次の見出しの手前まで */
  const rangeOf = (at: HTMLElement) => {
    const r = at.getBoundingClientRect();
    if (at.tagName !== "H2") return r;
    const next = heads[heads.indexOf(at) + 1];
    const bottom = next
      ? next.getBoundingClientRect().top
      : document.documentElement.scrollHeight - scrollY;
    return { top: r.top, bottom, height: r.height };
  };
  /** 読んでいる場所：上端が画面の上半分まで来ていて、まだ画面に残っているもののうち、いちばん下 */
  const reading = () => {
    const head = view().top - scrollY;
    let best: (typeof places)[number] | null = null;
    let bt = -Infinity;
    for (const p of places) {
      const r = rangeOf(p.at);
      if (r.height === 0 || r.top > innerHeight * 0.55 || r.bottom < head + 24) continue;
      if (r.top > bt) {
        bt = r.top;
        best = p;
      }
    }
    return best;
  };
  let guiding = false;
  /** 最後に投げられた時刻 */
  let thrownAt = -Infinity;
  /** 読んでいる場所の近くへ移り、初めて来た場所なら一言で案内する（スクロールが止まっているときだけ） */
  const guide = async () => {
    if (!joined || guiding || talking || mode !== "rest") return;
    // 何か言っているあいだ（押された・止まったときの一言も）は、さえぎらない
    if (say.classList.contains("is-on")) return;
    // 投げられたあとは、しばらくその場で落ち着いてから案内に戻る
    if (performance.now() - thrownAt < 10000) return;
    if (performance.now() - lastScroll < 500) return;
    const p = reading();
    // 案内する場所のない所では、今いる所の近くを選ぶ
    focusY = p ? p.at.getBoundingClientRect().top + scrollY : null;
    if (!p) return;
    if (told.has(p.key)) return;
    guiding = true;
    try {
      // 場所から離れているときだけ近くへ移る（近ければその場で言う。選び直して行ったり来たりしない）
      const to = Math.abs(y - (focusY ?? y)) > innerHeight * 0.3 ? choose(points()) : null;
      if (to && Math.hypot(to.x - x, to.y - y) > 40) await travel(to);
      // 移るあいだに掴まれた・読み進められたら、次の機会に言う
      if (mode !== "rest" || reading() !== p || performance.now() - lastScroll < 500) return;
      talking = true;
      await speak(p.text);
      // 押されて別の一言に変わったら、また来たときに言い直す
      if (say.textContent === p.text) {
        told.add(p.key);
        // 相棒は案内を聞いて、ときどき相づちを打つ（scripts/companion.ts）
        document.dispatchEvent(new CustomEvent("kume:guest-guided", { detail: { at: x } }));
      }
    } finally {
      guiding = false;
      talking = false;
    }
  };

  /* ---------- 会話（掴んで相棒と会わせたとき） ---------- */
  const CHAT = `kume-guest-${kind}-chat`;
  let nextChat = 0;
  try {
    nextChat = Number(sessionStorage.getItem(CHAT) ?? 0) || 0;
  } catch {}
  let chatting = false;
  let lastChat = -Infinity;
  /** 相棒がすぐそばにいるか（相棒の足もとと、この体の足もとで測る） */
  const nearBuddy = () => {
    const p = bus.pos;
    return (
      joined && !!p && Math.abs(p.x - x) < Math.max(w, 40) * 2.6 && Math.abs(p.y - y) < h * 1.6 + 30
    );
  };
  /** 会話の途中で掴まれた・投げられた */
  const interrupted = () => grabbed || mode === "thrown";
  const bubbleOn = () =>
    say.classList.contains("is-on") ||
    !!document.querySelector("[data-companion] [data-say].is-on");
  /** 相棒の番の一言（scripts/companion.ts）。言えたら true */
  const buddySay = (text: string) => {
    const detail: { text: string; at: number; said?: boolean } = { text, at: x };
    hush();
    document.dispatchEvent(new CustomEvent("kume:buddy-say", { detail }));
    return !!detail.said;
  };
  /**
   * 掴んで会わせたら、会話する（chats を順に一つ）。説明が先：案内・紹介の途中なら、それが終わってから。
   * 会ったかどうかは降ろした時点で決める（そのあと近くの立ち止まる点へ少し移っても続ける）
   */
  const converse = async () => {
    if (chatting || performance.now() - lastChat < 4000) return;
    chatting = true;
    try {
      for (let t = 0; t < 60 && (talking || guiding || bubbleOn()); t++) await sleep(200);
      if (talking || guiding || interrupted()) return;
      talking = true;
      const talk = lines.chats[nextChat % lines.chats.length] ?? [];
      nextChat++;
      try {
        sessionStorage.setItem(CHAT, String(nextChat));
      } catch {}
      for (const [who, text] of talk) {
        if (interrupted()) break;
        if (who === "buddy") {
          if (buddySay(text)) await sleep([...text].length * TYPE_MS + 1200);
          else await sleep(300);
        } else {
          await speak(text);
          await sleep(500);
        }
      }
      happy(1000);
    } finally {
      lastChat = performance.now();
      chatting = false;
      talking = false;
    }
  };
  /**
   * どちらかを、もう一方のすぐそばで放したら会話する。放した瞬間か、落ち着いた所のどちらかがそばならよい
   * （放したあと落ちたり漂ったりして離れても、会わせたことにする）
   */
  let releasedNear = false;
  const meetAfterDrop = () => {
    if (releasedNear || nearBuddy()) {
      // 立ち止まる点は、相棒と同じ高さの近くから選ぶ（並んで話す）
      focusY = bus.pos?.y ?? focusY;
      void converse();
      if (mode === "rest") window.setTimeout(() => check(false, true), 300);
    }
    releasedNear = false;
  };
  document.addEventListener("kume:buddy-released", () => {
    releasedNear = nearBuddy();
  });
  document.addEventListener("kume:buddy-dropped", meetAfterDrop);

  /** 自己紹介と作品の紹介（同じタブで初めて会ったときだけ）。終わったら案内を始める（途中で掴まれたら、そこでやめる） */
  const greet = async () => {
    let first = true;
    try {
      first = sessionStorage.getItem(HELLO) !== "1";
      sessionStorage.setItem(HELLO, "1");
    } catch {}
    if (first) {
      talking = true;
      try {
        // 相棒が「このページは案内役に任せる」と紹介するのを待ち（2.5 秒まで）、言い終えてから名乗る
        const buddySaying = () =>
          !!document.querySelector("[data-companion] [data-say].is-on") && !document.hidden;
        for (let t = 0; t < 12 && !buddySaying(); t++) await sleep(200);
        for (let t = 0; t < 30 && buddySaying(); t++) await sleep(200);
        await sleep(300);
        for (const text of lines.hello) {
          if (mode === "held" || mode === "thrown") break;
          await speak(text);
          await sleep(400);
        }
      } finally {
        talking = false;
      }
      happy(1200);
    }
    window.setTimeout(() => void guide(), first ? 900 : 1200);
  };

  // 相棒が足場を測れるようになったら現れる（スマホでは相棒が隠れて始まるが、測るのはできる）
  const ready = () => {
    if (join()) bus.listeners.delete(ready);
  };
  bus.listeners.add(ready);
  const until = performance.now() + 15000;
  const poll = window.setInterval(() => {
    ready();
    if (joined || performance.now() > until) clearInterval(poll);
  }, 200);
  ready();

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
    if (grabbed || !joined) return;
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

  /** スマホ：飛ぶ向きへ少し傾いて落ち、下の足場に着地する */
  const phoneThrow = async (vx: number, vy: number): Promise<boolean> => {
    const span = () => bus.spans?.(y - innerHeight * 1.5, y + innerHeight * 2, w, h, id) ?? [];
    // ページを伸ばさない（層の位置もスクロールできる範囲に入る）
    const maxY = document.documentElement.scrollHeight - 1;
    let spans = span();
    let range = y + innerHeight * 2;
    let last = performance.now();
    const t0 = last;
    let tilt = 0;
    for (;;) {
      const now = await frame();
      if (grabbed) return false;
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const py = y;
      vy += 2200 * dt;
      vx *= Math.exp(-dt * 1.2);
      x += vx * dt;
      y = Math.min(y + vy * dt, maxY);
      const docW = document.documentElement.clientWidth;
      if ((x < w / 2 + 2 && vx < 0) || (x > docW - w / 2 - 2 && vx > 0)) vx = 0;
      // 回らずに、飛ぶ向きへ少し傾く
      tilt += (clamp(vx * 0.03, -22, 22) - tilt) * (1 - Math.exp(-dt * 8));
      hop.style.rotate = `${tilt.toFixed(1)}deg`;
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
    hop.style.rotate = "";
    hop.animate([{ rotate: `${tilt.toFixed(1)}deg` }, { rotate: "0deg" }], {
      duration: 260,
      easing: EASE_OUT,
    });
    squash(1.12, 0.86, 280);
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
    // 投げられた所の近くで落ち着く（案内の場所へは、少し間をおいてから寄る）
    focusY = null;
    thrownAt = performance.now();
    // 相棒のそばに投げ込まれたら、会話になる
    if (talk) meetAfterDrop();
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
    releasedNear = nearBuddy();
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
    // 外れても押したままなら、掴み直す
    if (press && e.pointerId === press.id && e.buttons !== 0)
      try {
        svg.setPointerCapture(e.pointerId);
        if (svg.hasPointerCapture(e.pointerId)) return;
      } catch {}
    endPress(e, true);
  });
}
