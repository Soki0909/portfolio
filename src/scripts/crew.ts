/**
 * 作品のキャラクター（components/RecooplayCrew.astro）の振る舞い。
 * - 床に並んでまばたきし、話している相手のほうへ目を向ける。押すと一言
 * - 相棒（scripts/companion.ts）が床まで会いに来たら、data/companion.ts の meet を演じて仲間になる。
 *   仲間になると床を離れ、相棒の跳んだ跡（scripts/buddy-bus.ts）を少し遅れてたどり、ページを飛び回ってついていく。
 *   相棒が立ち止まると、近くの空いた所へ跳んで並び、相棒と talks を掛け合う（相棒の番は "kume:buddy-say" で頼む）
 * - 仲間になったことは同じタブのあいだ覚えておき、また来たときは最初からついてくる
 * 動きを減らす設定では何もしない（床に並んで立っているだけ）。
 */
import type { CrewLine, CrewLines, CrewMember } from "../data/companion";
import { buddyBus, type BuddySample } from "./buddy-bus";

// tokens.css の --ease-* と同じ曲線
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_IN = "cubic-bezier(0.55, 0, 0.75, 0.05)";
/** 一字を出す間隔と、吹き出しを出しておく時間（相棒と同じ） */
const TYPE_MS = 55;
const showMs = (text: string) => 1900 + [...text].length * 150;
/** 目を向けるときの、目のずれ（SVG の座標。表示上はおよそ 1px） */
const LOOK = 6;
/** 相棒の跡をたどる遅れ（1 体目と、1 体ごとの追加。ms） */
const DELAY = 170;
const DELAY_STEP = 130;
/** 相棒が止まってから、並びに行くまでの間（ms） */
const SETTLE = 420;

type Mode = "home" | "trail" | "leap" | "spot";
interface Leap {
  x0: number;
  y0: number;
  t0: number;
  /** ms */
  T: number;
  /** 弧の高さ（px） */
  H: number;
  to: () => { x: number; y: number };
  then: "trail" | "spot";
}
interface Member {
  key: CrewMember;
  i: number;
  el: HTMLElement;
  say: HTMLElement;
  hop: SVGGElement;
  pose: SVGGElement;
  look: SVGGElement;
  eyes: SVGGElement;
  /** 足もとの中心（文書座標） */
  x: number;
  y: number;
  w: number;
  h: number;
  mode: Mode;
  leap?: Leap;
  /** 並びに行く所（決まっていれば） */
  spot?: { x: number; y: number } | undefined;
  timer?: number;
  typer?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function initCrew() {
  const root = document.querySelector<HTMLElement>("[data-crew]");
  const json = document.getElementById("crew-lines");
  if (!root || !json) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let lines: CrewLines;
  try {
    lines = JSON.parse(json.textContent ?? "") as CrewLines;
  } catch {
    return;
  }
  const name = root.dataset.crew ?? "crew";
  const JOINED = `kume-crew-${name}-joined`;
  const TALK = `kume-crew-${name}`;
  const bus = buddyBus();

  const all: Member[] = [...root.querySelectorAll<HTMLElement>("[data-member]")].map((el, i) => ({
    key: el.dataset.member as CrewMember,
    i,
    el,
    say: el.querySelector<HTMLElement>("[data-crew-say]")!,
    hop: el.querySelector<SVGGElement>("[data-crew-hop]")!,
    pose: el.querySelector<SVGGElement>("[data-crew-pose]")!,
    look: el.querySelector<SVGGElement>("[data-crew-look]")!,
    eyes: el.querySelector<SVGGElement>("[data-crew-eyes]")!,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    mode: "home",
  }));
  const members = new Map(all.map((m) => [m.key, m]));

  /* ---------- まばたき・目線 ---------- */
  const blink = (m: Member) => {
    m.eyes.animate(
      [
        { scale: "1 1" },
        { scale: "1 0.12", offset: 0.4 },
        { scale: "1 0.12", offset: 0.6 },
        { scale: "1 1" },
      ],
      { duration: 220, easing: EASE_IO },
    );
    window.setTimeout(() => blink(m), 2600 + Math.random() * 4200);
  };
  all.forEach((m, i) => window.setTimeout(() => blink(m), 600 + i * 900 + Math.random() * 1500));

  const centerX = (e: Element) => {
    const r = e.getBoundingClientRect();
    return r.left + r.width / 2;
  };
  const eyesTo = (m: Member, dir: number) => {
    m.look.style.translate = `${dir * LOOK}px 0`;
  };
  /** 話し手のほうを見る（話し手は正面）。x は画面上の位置 */
  const lookAt = (x: number | null, speaker?: Member) => {
    for (const m of all) eyesTo(m, x === null || m === speaker ? 0 : Math.sign(x - centerX(m.el)));
  };
  const buddyX = () => {
    const b = document.querySelector("[data-companion]");
    return b && b.getBoundingClientRect().width > 0 ? centerX(b) : null;
  };
  const happy = (m: Member, ms = 900) => {
    m.el.dataset.expr = "happy";
    window.setTimeout(() => delete m.el.dataset.expr, ms);
  };
  /** その場で小さく跳ぶ */
  const hopOnce = (m: Member, h = 8) =>
    m.hop.animate(
      [
        { translate: "0 0", easing: EASE_OUT },
        { translate: `0 ${-h}px`, offset: 0.45, easing: EASE_IN },
        { translate: "0 0" },
      ],
      { duration: 380 },
    );

  /* ---------- 喋る ---------- */
  /** 吹き出しが画面の左右からはみ出さないようにずらす（しっぽはキャラクターの上に残す） */
  const place = (m: Member) => {
    const w = m.say.offsetWidth;
    const vw = document.documentElement.clientWidth;
    const left = centerX(m.el) - w / 2;
    const room = w / 2 - 12;
    const shift = left < 8 ? 8 - left : left + w > vw - 8 ? vw - 8 - (left + w) : 0;
    m.say.style.setProperty("--say-shift", `${clamp(shift, -room, room).toFixed(1)}px`);
  };
  const hush = (m: Member) => {
    clearTimeout(m.timer);
    clearInterval(m.typer);
    m.say.classList.remove("is-on");
  };
  /** 一字ずつ出す。出し終えるまで待つ */
  const speak = async (m: Member, text: string) => {
    for (const o of all) if (o !== m) hush(o);
    document.dispatchEvent(new CustomEvent("kume:buddy-hush"));
    const chars = [...text];
    m.say.style.width = "";
    m.say.textContent = text;
    m.say.style.width = `${m.say.offsetWidth}px`;
    place(m);
    m.say.textContent = "";
    m.say.classList.add("is-on");
    m.pose.animate(
      [
        { scale: "1 1" },
        { scale: "1.06 0.9", offset: 0.3 },
        { scale: "0.97 1.05", offset: 0.65 },
        { scale: "1 1" },
      ],
      { duration: 420, easing: EASE_IO },
    );
    lookAt(centerX(m.el), m);
    let n = 0;
    clearInterval(m.typer);
    m.typer = window.setInterval(() => {
      m.say.textContent = chars.slice(0, ++n).join("");
      if (n >= chars.length) clearInterval(m.typer);
    }, TYPE_MS);
    clearTimeout(m.timer);
    m.timer = window.setTimeout(() => {
      hush(m);
      if (Math.random() < 0.4) happy(m);
    }, showMs(text));
    await sleep(chars.length * TYPE_MS + 700);
  };
  /** 相棒に頼む。言えなかったら（掴まれている・いない）false */
  const buddySpeak = async (text: string, at: number) => {
    const detail: { text: string; at: number; said?: boolean } = { text, at };
    all.forEach(hush);
    document.dispatchEvent(new CustomEvent("kume:buddy-say", { detail }));
    if (!detail.said) return false;
    lookAt(buddyX());
    await sleep([...text].length * TYPE_MS + 900);
    return true;
  };
  /** 相棒から見た話し相手の位置（文書の x）：仲間なら並んでいる子の真ん中、床にいれば床の真ん中 */
  const crowdX = () => {
    const out = all.filter((m) => m.mode !== "home");
    if (!out.length) {
      const r = root.getBoundingClientRect();
      return r.left + r.width / 2 + scrollX;
    }
    return out.reduce((s, m) => s + m.x, 0) / out.length;
  };
  /** 掛け合いを演じる。keep が偽になったら（相棒が動き出したら）やめる */
  const perform = async (talk: CrewLine[], keep: () => boolean) => {
    for (const [who, text] of talk) {
      if (!keep()) return;
      if (who === "buddy") {
        if (!(await buddySpeak(text, crowdX()))) await sleep(400);
      } else {
        const m = members.get(who);
        if (m) await speak(m, text);
      }
    }
  };

  /* ---------- ついていく ---------- */
  /** 相棒の跡の、時刻 t の位置（前後の記録の間は直線で補う） */
  const trailAt = (t: number): BuddySample | null => {
    const tr = bus.trail;
    const last = tr[tr.length - 1];
    const first = tr[0];
    if (!last || !first) return null;
    if (t >= last.t) return last;
    if (t <= first.t) return first;
    let lo = 0;
    let hi = tr.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (tr[mid]!.t <= t) lo = mid;
      else hi = mid;
    }
    const a = tr[lo]!;
    const b = tr[hi]!;
    // 間があいている（止まっていた・画面の外から現れた）ときは、次の記録までその場に留まる
    if (b.t - a.t > 120) return a;
    const k = (t - a.t) / (b.t - a.t);
    return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, air: a.air || b.air };
  };
  const delayOf = (m: Member) => DELAY + m.i * DELAY_STEP;
  const behind = (m: Member) => () => trailAt(performance.now() - delayOf(m)) ?? m;

  const put = (m: Member) => {
    m.el.style.translate = `${(m.x - m.w / 2).toFixed(1)}px ${(m.y - m.h).toFixed(1)}px`;
  };
  const setAir = (m: Member, air: boolean) => {
    if (air) m.el.dataset.air = "";
    else delete m.el.dataset.air;
  };
  /** 弧を描いて跳ぶ。行き先は跳んでいるあいだも追う（動いている相棒の跡など） */
  const leapTo = (m: Member, to: Leap["to"], then: Leap["then"]) => {
    const p = to();
    const d = Math.hypot(p.x - m.x, p.y - m.y);
    m.leap = {
      x0: m.x,
      y0: m.y,
      t0: performance.now(),
      T: clamp(300 + d * 0.9, 340, 820),
      H: clamp(16 + d * 0.12, 16, 70) + Math.max(0, m.y - p.y) * 0.5,
      to,
      then,
    };
    m.mode = "leap";
    setAir(m, true);
    eyesTo(m, Math.sign(p.x - m.x));
    m.pose.animate([{ scale: "1.12 0.84" }, { scale: "0.92 1.1" }, { scale: "1 1" }], {
      duration: 260,
      easing: EASE_OUT,
    });
    wake();
  };
  const land = (m: Member) => {
    setAir(m, false);
    eyesTo(m, 0);
    m.pose.animate([{ scale: "1.12 0.86" }, { scale: "1 1" }], { duration: 220, easing: EASE_OUT });
  };

  /** 相棒が止まって、4 人が並びに行った所（相棒の位置）。相棒が動き出したら null */
  let settled: BuddySample | null = null;
  let lastAsk = 0;
  /**
   * まだ並ぶ所の決まっていない、跡をたどっている子に所を決めて跳ばせる（相棒の右・左の近い所から交互に）。
   * 遅れて着地した子にも、あとから決める。空いた所が足りなければ、相棒の左右に間をあけて立つ
   */
  const lineUp = (at: BuddySample, now: number) => {
    if (now - lastAsk < 250) return;
    lastAsk = now;
    const ready = all.filter((m) => m.mode === "trail" && !m.spot);
    if (!ready.length) return;
    const w = ready[0]!.w;
    const found = bus.spots?.(4, w);
    if (!found) return;
    settled = at;
    const taken = all.flatMap((m) => (m.spot ? [m.spot] : []));
    const free = found.filter(
      (s) => !taken.some((t) => Math.abs(t.y - s.y) < 3 && Math.abs(t.x - s.x) < w + 4),
    );
    const left = free.filter((s) => s.x <= at.x).sort((a, b) => b.x - a.x);
    const right = free.filter((s) => s.x > at.x).sort((a, b) => a.x - b.x);
    ready.forEach((m, k) => {
      const first = k % 2 === 0 ? right : left;
      const second = k % 2 === 0 ? left : right;
      const side = m.i % 2 === 0 ? 1 : -1;
      const s = first.shift() ??
        second.shift() ?? {
          x: at.x + side * (bus.width / 2 + w / 2 + 4 + Math.floor(m.i / 2) * (w + 6)),
          y: at.y,
        };
      m.spot = s;
      window.setTimeout(() => {
        if (settled === at && m.mode === "trail" && m.spot === s) leapTo(m, () => s, "spot");
      }, k * 110);
    });
  };
  /** 並んでいた子を、跡をたどりに戻す */
  const unsettle = () => {
    settled = null;
    for (const m of all) {
      if (m.mode === "home") continue;
      delete m.spot;
      if (m.mode === "spot")
        window.setTimeout(() => {
          if (!settled && m.mode === "spot") leapTo(m, behind(m), "trail");
        }, m.i * 90);
    }
    wake();
  };
  // 画面の大きさが変わると足場がずれるので、並び直す
  addEventListener("resize", () => {
    if (joined) unsettle();
  });

  let frame = 0;
  function wake() {
    if (!frame) frame = requestAnimationFrame(loop);
  }
  function loop(now: number) {
    frame = 0;
    const last = bus.trail[bus.trail.length - 1];
    let moving = false;
    // 相棒が動き出したら、並んでいた子も跡をたどりに戻る（少しずつずらして）
    if (settled && last && Math.hypot(last.x - settled.x, last.y - settled.y) > 30) unsettle();
    for (const m of all) {
      if (m.mode === "trail") {
        const p = trailAt(now - delayOf(m));
        if (p) {
          if (Math.abs(p.x - m.x) > 0.5) eyesTo(m, Math.sign(p.x - m.x));
          m.x = p.x;
          m.y = p.y;
          setAir(m, p.air);
          put(m);
        }
        moving = true;
      } else if (m.mode === "leap" && m.leap) {
        const l = m.leap;
        const e = clamp((now - l.t0) / l.T, 0, 1);
        const p = l.to();
        m.x = l.x0 + (p.x - l.x0) * e;
        m.y = l.y0 + (p.y - l.y0) * e - 4 * l.H * e * (1 - e);
        put(m);
        if (e >= 1) {
          m.mode = l.then;
          delete m.leap;
          if (m.mode === "spot") land(m);
        }
        moving = true;
      }
    }
    // 相棒が止まって少したったら、近くに並ぶ（宙・掴まれているあいだは bus.spots が null を返す）。
    // 並んだあとに着地した子も、あとから並ぶ
    const waiting = all.some((m) => m.mode === "trail" && !m.spot);
    if (joined && waiting && last && now - last.t > SETTLE) lineUp(last, now);
    // 並び終えて相棒も止まっていれば、次に相棒が動くまで休む（bus.listeners で起きる）
    if (moving || (joined && waiting)) wake();
  }

  /** 床を離れて仲間になる（ページの上の層へ移り、相棒の跡へ跳ぶ） */
  let joined = false;
  const join = () => {
    if (joined) return;
    joined = true;
    try {
      sessionStorage.setItem(JOINED, "1");
    } catch {}
    const layer = document.createElement("div");
    layer.dataset.crewLayer = "";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
    const rects = all.map((m) => m.el.getBoundingClientRect());
    root.dataset.joined = "";
    all.forEach((m, k) => {
      const r = rects[k]!;
      m.w = r.width;
      m.h = r.height;
      m.x = r.left + r.width / 2 + scrollX;
      m.y = r.bottom + scrollY;
      m.el.dataset.away = "";
      layer.append(m.el);
      put(m);
      window.setTimeout(() => leapTo(m, behind(m), "trail"), k * 160);
    });
    bus.listeners.add(wake);
    void chat();
  };

  /* ---------- 掛け合い ---------- */
  let next = 0;
  try {
    next = Number(sessionStorage.getItem(TALK) ?? 0) % lines.talks.length || 0;
  } catch {}
  /** 仲間になってから：相棒が止まって 4 人が並び、画面に見えているあいだ、間をあけて掛け合う */
  const chat = async () => {
    await sleep(2400);
    for (;;) {
      const at = settled;
      const keep = () => !!at && settled === at && !document.hidden;
      const vy = at ? (at.y - scrollY) / innerHeight : -1;
      if (keep() && all.every((m) => m.mode === "spot") && vy > 0.1 && vy < 1) {
        const talk = lines.talks[next] ?? [];
        next = (next + 1) % lines.talks.length;
        try {
          sessionStorage.setItem(TALK, String(next));
        } catch {}
        await perform(talk, keep);
        await sleep(1600);
        lookAt(null);
        await sleep(5200 + Math.random() * 5000);
      } else await sleep(800);
    }
  };

  /** 会いに来た相棒と、仲間になる掛け合い */
  let meeting = false;
  document.addEventListener("kume:buddy-meet", async () => {
    if (joined || meeting) return;
    meeting = true;
    await sleep(600);
    await perform(lines.meet, () => true);
    await sleep(500);
    all.forEach((m, k) => window.setTimeout(() => happy(m, 1200), k * 120));
    await sleep(700);
    join();
  });
  // 前に仲間になっていれば、相棒が現れたらすぐについてくる
  let before = false;
  try {
    before = sessionStorage.getItem(JOINED) === "1";
  } catch {}
  if (before) {
    const ready = () => {
      if (!joined && bus.shown && bus.trail.length) {
        bus.listeners.delete(ready);
        join();
      }
    };
    bus.listeners.add(ready);
    ready();
  }

  /* ---------- 押されたとき ---------- */
  for (const m of all)
    m.el.addEventListener("click", () => {
      void speak(m, pick(lines.poke[m.key]) ?? "");
      if (m.mode === "home" || m.mode === "spot") hopOnce(m);
    });
}
