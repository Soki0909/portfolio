/**
 * 作品のキャラクター（components/RecooplayCrew.astro）の振る舞い。
 * - 床の左の区画を歩き回る（散歩・その場で跳ぶ・くるっと回る・馬跳びで入れ替わる）。右の区画は相棒が立つ所
 * - まばたきし、話している相手のほうへ目を向ける
 * - 床が画面に見えているあいだ、data/companion.ts の掛け合いと分担操作を交互に、間をあけて演じる。
 *   相棒の番は "kume:buddy-say" で相棒（scripts/companion.ts）に頼む（相棒が掴まれている・いないときは飛ばす）
 * - 分担操作：4 人の画面に担当のコントローラーが出て、押すと色の線が相棒へ伸び、"kume:buddy-drive" で相棒を動かす
 * - 押すと、そのキャラクターが一言言って、いつもの担当で相棒を動かす
 * 動きを減らす設定では何もしない（並んで立っているだけ）。
 */
import type { CrewLine, CrewLines, CrewMember, CrewRole } from "../data/companion";

// tokens.css の --ease-* と同じ曲線（落ちるときは --ease-in で加速する）
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
const EASE_FALL = "cubic-bezier(0.55, 0, 0.75, 0.05)";
/** 一字を出す間隔と、吹き出しを出しておく時間（相棒と同じ） */
const TYPE_MS = 55;
const showMs = (text: string) => 1900 + [...text].length * 150;
/** 目を向けるときの、目のずれ（SVG の座標。表示上はおよそ 1px） */
const LOOK = 6;
/** 歩く速さ（px/s）と、隣との最小の間 */
const WALK = 46;
const GAP = 6;

interface Member {
  key: CrewMember;
  el: HTMLElement;
  say: HTMLElement;
  hop: SVGGElement;
  pose: SVGGElement;
  look: SVGGElement;
  eyes: SVGGElement;
  /** 床の上の位置（左端、床の左端から px） */
  x: number;
  /** 歩く・跳ぶなどの動きの最中 */
  moving: boolean;
  /** 喋っている */
  talking: boolean;
  timer?: number;
  typer?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const finished = (a: Animation) =>
  a.finished.then(
    () => undefined,
    () => undefined,
  );

export function initCrew() {
  const root = document.querySelector<HTMLElement>("[data-crew]");
  const json = document.getElementById("crew-lines");
  const wires = root?.querySelector<SVGSVGElement>("[data-crew-wires]");
  if (!root || !json || !wires) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let lines: CrewLines;
  try {
    lines = JSON.parse(json.textContent ?? "") as CrewLines;
  } catch {
    return;
  }
  const name = root.dataset.crew ?? "crew";

  const members = new Map<CrewMember, Member>();
  for (const el of root.querySelectorAll<HTMLElement>("[data-member]")) {
    const key = el.dataset.member as CrewMember;
    members.set(key, {
      key,
      el,
      say: el.querySelector<HTMLElement>("[data-crew-say]")!,
      hop: el.querySelector<SVGGElement>("[data-crew-hop]")!,
      pose: el.querySelector<SVGGElement>("[data-crew-pose]")!,
      look: el.querySelector<SVGGElement>("[data-crew-look]")!,
      eyes: el.querySelector<SVGGElement>("[data-crew-eyes]")!,
      x: 0,
      moving: false,
      talking: false,
    });
  }
  const all = [...members.values()];

  /* ---------- 床の上の位置 ---------- */
  /** 体の幅と、4 人が歩ける区画の幅（右の残りは相棒の区画） */
  let mw = 32;
  let zone = 200;
  const measure = () => {
    mw = all[0]?.el.offsetWidth || 32;
    const w = root.clientWidth;
    zone = Math.max(mw * 4 + GAP * 3, w - clamp(w * 0.42, 150, 230));
  };
  const put = (m: Member) => {
    m.el.style.translate = `${m.x.toFixed(1)}px 0`;
  };
  /** 動き終えた子を、今の区画の中へ収める（動いているあいだに画面が狭くなったとき） */
  const fit = (m: Member) => {
    m.x = clamp(m.x, 0, Math.max(0, zone - mw));
    put(m);
  };
  // 最初の位置は CSS の left（JS が動かす前に重ならない）。以後は translate で動かす
  measure();
  for (const m of all) {
    m.x = m.el.offsetLeft;
    m.el.style.left = "0";
    put(m);
  }
  /** 左から順の並び（追い越さない。入れ替わるのは馬跳びだけ） */
  const order = () => [...all].sort((a, b) => a.x - b.x);
  const room = (m: Member) => {
    const o = order();
    const i = o.indexOf(m);
    const prev = o[i - 1];
    const next = o[i + 1];
    return {
      lo: prev ? prev.x + mw + GAP : 0,
      hi: next ? next.x - mw - GAP : zone - mw,
      prev,
      next,
    };
  };
  new ResizeObserver(() => {
    measure();
    // 狭くなったら、右から順に区画の中へ詰める
    let hi = zone - mw;
    for (const m of order().reverse()) {
      // 動いている子は、着いたところで収め直す（fit）。並びの詰めには今の位置を使う
      if (!m.moving) {
        m.x = clamp(m.x, 0, Math.max(0, hi));
        put(m);
      }
      hi = Math.min(hi, m.x) - mw - GAP;
    }
  }).observe(root);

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
    for (const m of all) {
      if (m.moving) continue;
      eyesTo(m, x === null || m === speaker ? 0 : Math.sign(x - centerX(m.el)));
    }
  };
  const buddyEl = () => {
    const b = document.querySelector("[data-companion]");
    return b && b.getBoundingClientRect().width > 0 ? b : null;
  };
  const buddyX = () => {
    const b = buddyEl();
    return b ? centerX(b) : null;
  };

  /* ---------- 動き ---------- */
  /** その場で跳ぶ（h：高さ px） */
  const jump = async (m: Member, h = 16, ms = 520) => {
    m.pose.animate([{ scale: "1 1" }, { scale: "1.12 0.84" }, { scale: "0.94 1.08" }], {
      duration: 140,
      easing: EASE_OUT,
    });
    await finished(
      m.hop.animate(
        [
          { translate: "0 0", easing: EASE_OUT },
          { translate: `0 ${-h}px`, offset: 0.5, easing: EASE_FALL },
          { translate: "0 0" },
        ],
        { duration: ms, delay: 120 },
      ),
    );
    m.pose.animate([{ scale: "1.1 0.86" }, { scale: "1 1" }], { duration: 200, easing: EASE_OUT });
  };
  /** tx まで歩く（一歩ごとに小さく弾み、進むほうへ少し傾く） */
  const walk = async (m: Member, tx: number) => {
    const dist = Math.abs(tx - m.x);
    if (dist < 2) return;
    const dir = Math.sign(tx - m.x);
    const ms = (dist / WALK) * 1000;
    m.moving = true;
    eyesTo(m, dir);
    const steps = Math.max(1, Math.round(ms / 240));
    m.hop.animate(
      [
        { translate: "0 0", rotate: "0deg" },
        { translate: "0 -3px", rotate: `${dir * 5}deg`, offset: 0.5 },
        { translate: "0 0", rotate: "0deg" },
      ],
      { duration: ms / steps, iterations: steps, easing: EASE_IO },
    );
    const from = m.x;
    await finished(
      m.el.animate([{ translate: `${from}px 0` }, { translate: `${tx}px 0` }], {
        duration: ms,
        easing: "linear",
      }),
    );
    m.x = tx;
    fit(m);
    eyesTo(m, 0);
    m.moving = false;
  };
  /** くるっと回る（体を裏返して戻す） */
  const spin = async (m: Member) => {
    m.moving = true;
    await finished(
      m.hop.animate([{ scale: "1 1" }, { scale: "-1 1", offset: 0.5 }, { scale: "1 1" }], {
        duration: 700,
        easing: EASE_IO,
      }),
    );
    m.moving = false;
  };
  /** 隣を馬跳びで越えて、並びを入れ替える（越えられる子はかがむ） */
  const leapfrog = async (m: Member, over: Member) => {
    const dir = Math.sign(over.x - m.x);
    const tx = over.x + dir * (mw + GAP);
    if (tx < 0 || tx > zone - mw) return false;
    // 跳んだ先に別の子がいれば、やめる
    if (all.some((o) => o !== m && o !== over && Math.abs(o.x - tx) < mw + GAP)) return false;
    m.moving = true;
    over.moving = true;
    eyesTo(m, dir);
    eyesTo(over, -dir);
    const ms = 760;
    over.pose.animate(
      [
        { scale: "1 1" },
        { scale: "1.12 0.7", offset: 0.3 },
        { scale: "1.12 0.7", offset: 0.7 },
        { scale: "1 1" },
      ],
      { duration: ms, easing: EASE_IO },
    );
    m.hop.animate(
      [
        { translate: "0 0", rotate: "0deg", easing: EASE_OUT },
        { translate: `0 ${-mw * 1.4}px`, rotate: `${dir * 12}deg`, offset: 0.5, easing: EASE_FALL },
        { translate: "0 0", rotate: "0deg" },
      ],
      { duration: ms },
    );
    await finished(
      m.el.animate([{ translate: `${m.x}px 0` }, { translate: `${tx}px 0` }], {
        duration: ms,
        easing: EASE_IO,
      }),
    );
    m.x = tx;
    fit(m);
    m.pose.animate([{ scale: "1.1 0.86" }, { scale: "1 1" }], { duration: 200, easing: EASE_OUT });
    eyesTo(m, 0);
    eyesTo(over, 0);
    m.moving = false;
    over.moving = false;
    return true;
  };
  const happy = (m: Member, ms = 900) => {
    m.el.dataset.expr = "happy";
    window.setTimeout(() => delete m.el.dataset.expr, ms);
  };

  /** 気ままな動き。掛け合いが始まってから（相棒が床まで来る途中に動くと、着く所をふさぐ）。分担操作のあいだはしない */
  let roam = false;
  let coopOn = false;
  const wander = async () => {
    for (;;) {
      await sleep(1400 + Math.random() * 2600);
      if (!roam || coopOn || document.hidden || !visible) continue;
      const free = all.filter((m) => !m.moving && !m.talking);
      const m = pick(free);
      if (!m) continue;
      const r = room(m);
      const p = Math.random();
      if (p < 0.5) {
        if (r.hi - r.lo < 4) continue;
        await walk(m, clamp(r.lo + Math.random() * (r.hi - r.lo), r.lo, r.hi));
      } else if (p < 0.65) {
        await jump(m, 10 + Math.random() * 10);
        if (Math.random() < 0.5) happy(m);
      } else if (p < 0.77) {
        await spin(m);
      } else {
        const over = Math.random() < 0.5 ? (r.prev ?? r.next) : (r.next ?? r.prev);
        if (over && !over.moving && !over.talking) await leapfrog(m, over);
      }
    }
  };

  /* ---------- 喋る ---------- */
  /** 吹き出しが画面の左右からはみ出さないようにずらす（しっぽはキャラクターの上に残す） */
  const place = (m: Member) => {
    const w = m.say.offsetWidth;
    const vw = document.documentElement.clientWidth;
    const left = centerX(m.el) - w / 2;
    const room = w / 2 - 12;
    const shift = left < 8 ? 8 - left : left + w > vw - 8 ? vw - 8 - (left + w) : 0;
    m.say.style.setProperty(
      "--say-shift",
      `${Math.max(-room, Math.min(room, shift)).toFixed(1)}px`,
    );
  };
  const hush = (m: Member) => {
    clearTimeout(m.timer);
    clearInterval(m.typer);
    m.say.classList.remove("is-on");
    m.talking = false;
  };
  /** 一字ずつ出す。出し終えるまで待つ */
  const speak = async (m: Member, text: string) => {
    for (const o of all) if (o !== m) hush(o);
    document.dispatchEvent(new CustomEvent("kume:buddy-hush"));
    m.talking = true;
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
  const buddySpeak = async (text: string) => {
    const r = root.getBoundingClientRect();
    const detail: { text: string; at: number; said?: boolean } = {
      text,
      at: r.left + r.width / 2 + scrollX,
    };
    all.forEach(hush);
    document.dispatchEvent(new CustomEvent("kume:buddy-say", { detail }));
    if (!detail.said) return false;
    lookAt(buddyX());
    await sleep([...text].length * TYPE_MS + 900);
    return true;
  };

  /* ---------- 分担操作 ---------- */
  const setRole = (m: Member, role: CrewRole | null) => {
    if (!role) {
      delete m.el.dataset.role;
      return;
    }
    if (m.el.dataset.role === role) return;
    m.el.dataset.role = role;
    m.el.querySelector(`[data-ctrl="${role}"]`)?.animate(
      [
        { opacity: 0, scale: "0.4" },
        { opacity: 1, scale: "1" },
      ],
      { duration: 320, easing: EASE_OUT },
    );
  };
  /** コントローラーを押す動き */
  const pressCtrl = (m: Member, role: CrewRole) => {
    const knob = m.el.querySelector<SVGElement>(`[data-ctrl="${role}"] [data-knob]`);
    const frames: Record<CrewRole, Keyframe[]> = {
      move: [
        { translate: "0 0" },
        { translate: "8px 0", offset: 0.3 },
        { translate: "8px 0", offset: 0.7 },
        { translate: "0 0" },
      ],
      look: [{ translate: "0 0" }, { translate: "-14px 0", offset: 0.5 }, { translate: "0 0" }],
      jump: [{ scale: "1" }, { scale: "0.7", offset: 0.3 }, { scale: "1" }],
      dash: [
        { scale: "1" },
        { scale: "0.7", offset: 0.2 },
        { scale: "1", offset: 0.4 },
        { scale: "0.7", offset: 0.6 },
        { scale: "1" },
      ],
    };
    knob?.animate(frames[role], { duration: 600, easing: EASE_IO });
    m.pose.animate([{ scale: "1 1" }, { scale: "1.06 0.92", offset: 0.3 }, { scale: "1 1" }], {
      duration: 300,
      easing: EASE_IO,
    });
  };
  /** コントローラーから相棒へ、色の線を伸ばす（流れる点線。しばらくして消える） */
  const wire = (m: Member) => {
    const b = buddyEl();
    if (!b) return;
    const rr = root.getBoundingClientRect();
    const mr = m.el.getBoundingClientRect();
    const br = b.getBoundingClientRect();
    const x1 = mr.left + mr.width / 2 - rr.left;
    const y1 = mr.top + mr.height * 0.25 - rr.top;
    const x2 = br.left + br.width / 2 - rr.left;
    const y2 = br.top + br.height * 0.3 - rr.top;
    const top = Math.min(y1, y2) - mw * 1.3;
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", `M${x1} ${y1}C${x1} ${top} ${x2} ${top} ${x2} ${y2}`);
    p.style.stroke = `var(--recooplay-${m.key})`;
    wires.append(p);
    const flow = p.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: -22 }], {
      duration: 500,
      iterations: Infinity,
    });
    p.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
      {
        duration: 1500,
        easing: "linear",
      },
    ).finished.then(
      () => (flow.cancel(), p.remove()),
      () => (flow.cancel(), p.remove()),
    );
  };
  /** 相棒の区画（文書の x） */
  const lane = () => {
    const r = root.getBoundingClientRect();
    return { lo: r.left + zone + scrollX, hi: r.right + scrollX };
  };
  /** 担当の操作を押して相棒を動かす。相棒が動いたら true */
  const press = (m: Member, role: CrewRole) => {
    pressCtrl(m, role);
    wire(m);
    const detail: { act: string; lo: number; hi: number; ok?: boolean } = { act: role, ...lane() };
    document.dispatchEvent(new CustomEvent("kume:buddy-drive", { detail }));
    return !!detail.ok;
  };
  /** 4 人そろって押し、そろって跳ぶ */
  const sync = () => {
    for (const m of all) {
      const role = (m.el.dataset.role as CrewRole | undefined) ?? lines.usual[m.key];
      pressCtrl(m, role);
      wire(m);
      void jump(m, 22, 600);
      window.setTimeout(() => happy(m, 1400), 700);
    }
    const detail: { act: string; lo: number; hi: number; ok?: boolean } = {
      act: "sync",
      ...lane(),
    };
    document.dispatchEvent(new CustomEvent("kume:buddy-drive", { detail }));
  };

  /* ---------- 掛け合い ---------- */
  const say = async (line: CrewLine) => {
    const [who, text, act] = line;
    if (who === "buddy") {
      if (!(await buddySpeak(text))) await sleep(400);
      return;
    }
    const m = members.get(who);
    if (!m) return;
    if (!act) {
      await speak(m, text);
      return;
    }
    const talking = speak(m, text);
    await sleep(320);
    if (act === "sync") sync();
    else press(m, (m.el.dataset.role as CrewRole | undefined) ?? lines.usual[m.key]);
    // 相棒が動き終わるまで待つ
    await Promise.all([talking, sleep(1300)]);
  };
  /** 分担操作の場面：担当のコントローラーを出し、相棒のほうを向いて、台詞と操作を順に */
  const coop = async (lines_: CrewLine[], roles: Record<CrewMember, CrewRole>) => {
    coopOn = true;
    // 歩いている子が止まるのを待つ
    for (let i = 0; i < 80 && all.some((m) => m.moving); i++) await sleep(150);
    for (const [i, m] of all.entries()) {
      window.setTimeout(() => setRole(m, roles[m.key]), i * 140);
    }
    await sleep(700);
    for (const line of lines_) {
      if (!inView) break;
      await say(line);
    }
    await sleep(1400);
    for (const [i, m] of all.entries()) window.setTimeout(() => setRole(m, null), i * 120);
    coopOn = false;
  };

  const KEY = `kume-crew-${name}`;
  // 掛け合いと分担操作を交互に。どこまで演じたかは、同じタブのあいだ覚えておく
  let next = 0;
  const total = lines.talks.length + lines.coop.length;
  try {
    next = Number(sessionStorage.getItem(KEY) ?? 0) % total || 0;
  } catch {}
  const sceneAt = (i: number) => {
    // 0: 掛け合い 0、1: 分担 0、2: 掛け合い 1、3: 掛け合い 2、4: 分担 1、…（分担が尽きたら掛け合いだけ）
    const t: (() => Promise<void>)[] = [];
    let ti = 0;
    let ci = 0;
    while (t.length <= i) {
      const talk = lines.talks[ti];
      if (talk && (t.length % 3 !== 1 || ci >= lines.coop.length)) {
        ti++;
        t.push(async () => {
          for (const l of talk) {
            if (!inView) break;
            await say(l);
          }
        });
      } else {
        const c = lines.coop[ci++];
        if (!c) break;
        t.push(() => coop(c.lines, c.roles));
      }
    }
    return t[i];
  };
  let inView = false;
  let visible = false;
  let playing = false;
  const play = async (wait = 0) => {
    if (playing) return;
    playing = true;
    roam = true;
    await sleep(wait);
    while (inView && !document.hidden) {
      const scene = sceneAt(next);
      next = (next + 1) % total;
      try {
        sessionStorage.setItem(KEY, String(next));
      } catch {}
      if (scene) await scene();
      await sleep(1800);
      lookAt(null);
      await sleep(4200 + Math.random() * 3000);
    }
    playing = false;
  };
  // 相棒が床まで来たら始める。来ない（相棒がいない・届かない）ときは、見えてしばらくしたら始める
  let fallback: number | undefined;
  document.addEventListener("kume:buddy-meet", () => {
    clearTimeout(fallback);
    if (inView) void play(600);
  });
  new IntersectionObserver(
    ([e]) => {
      inView = !!e?.isIntersecting;
      clearTimeout(fallback);
      if (inView) fallback = window.setTimeout(() => void play(), playing ? 0 : 6000);
      else all.forEach(hush);
    },
    { threshold: 0.6 },
  ).observe(root);
  new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting;
  }).observe(root);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && inView) void play();
  });
  void wander();

  /* ---------- 押されたとき ---------- */
  for (const m of all)
    m.el.addEventListener("click", () => {
      void speak(m, pick(lines.poke[m.key]) ?? "");
      const role = (m.el.dataset.role as CrewRole | undefined) ?? lines.usual[m.key];
      const temp = !m.el.dataset.role;
      setRole(m, role);
      window.setTimeout(() => press(m, role), 260);
      if (temp)
        window.setTimeout(() => {
          if (!coopOn) setRole(m, null);
        }, 2200);
      if (!m.moving) void jump(m, 8, 380);
    });
}
