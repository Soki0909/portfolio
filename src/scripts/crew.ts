/**
 * 作品のキャラクター（components/RecooplayCrew.astro）の振る舞い。
 * - まばたきし、話している相手のほうへ目を向ける
 * - 床が画面に見えているあいだ、data/companion.ts の掛け合いを間をあけて順に演じる。
 *   相棒の番は "kume:buddy-say" で相棒（scripts/companion.ts）に頼む（相棒が掴まれている・いないときは飛ばす）
 * - 押すと、そのキャラクターが一言
 * 動きを減らす設定では何もしない（並んで立っているだけ）。
 */
import type { CrewLines, CrewSpeaker } from "../data/companion";

// tokens.css の --ease-* と同じ曲線
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
/** 一字を出す間隔と、吹き出しを出しておく時間（相棒と同じ） */
const TYPE_MS = 55;
const showMs = (text: string) => 1900 + [...text].length * 150;
/** 目を向けるときの、目のずれ（SVG の座標。表示上はおよそ 1px） */
const LOOK = 6;

interface Member {
  key: Exclude<CrewSpeaker, "buddy">;
  el: HTMLElement;
  say: HTMLElement;
  pose: SVGGElement;
  look: SVGGElement;
  eyes: SVGGElement;
  timer?: number;
  typer?: number;
}

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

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

  const members = new Map<string, Member>();
  for (const el of root.querySelectorAll<HTMLElement>("[data-member]")) {
    const key = el.dataset.member as Member["key"];
    members.set(key, {
      key,
      el,
      say: el.querySelector<HTMLElement>("[data-crew-say]")!,
      pose: el.querySelector<SVGGElement>("[data-crew-pose]")!,
      look: el.querySelector<SVGGElement>("[data-crew-look]")!,
      eyes: el.querySelector<SVGGElement>("[data-crew-eyes]")!,
    });
  }
  const all = [...members.values()];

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
  /** 話し手のほうを見る（話し手は正面）。x は画面上の位置 */
  const lookAt = (x: number | null, speaker?: Member) => {
    for (const m of all) {
      const dx = x === null || m === speaker ? 0 : Math.sign(x - centerX(m.el)) * LOOK;
      m.look.style.translate = `${dx}px 0`;
    }
  };
  const buddyX = () => {
    const b = document.querySelector("[data-companion]");
    return b && b.getBoundingClientRect().width > 0 ? centerX(b) : null;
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
      if (Math.random() < 0.4) {
        m.el.dataset.expr = "happy";
        window.setTimeout(() => delete m.el.dataset.expr, 900);
      }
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

  /* ---------- 掛け合い ---------- */
  const KEY = `kume-crew-${name}`;
  let next = 0;
  try {
    next = Number(sessionStorage.getItem(KEY) ?? 0) % lines.talks.length || 0;
  } catch {}
  let inView = false;
  let playing = false;
  const play = async (wait = 0) => {
    if (playing) return;
    playing = true;
    await sleep(wait);
    while (inView && !document.hidden) {
      const talk = lines.talks[next] ?? [];
      next = (next + 1) % lines.talks.length;
      try {
        sessionStorage.setItem(KEY, String(next));
      } catch {}
      for (const [who, text] of talk) {
        if (!inView) break;
        if (who === "buddy") {
          if (!(await buddySpeak(text))) await sleep(400);
        } else {
          const m = members.get(who);
          if (m) await speak(m, text);
        }
      }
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
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && inView) void play();
  });

  /* ---------- 押されたとき ---------- */
  for (const m of all)
    m.el.addEventListener("click", () => {
      void speak(m, pick(lines.poke[m.key]) ?? "");
      m.el.animate([{ translate: "0 0" }, { translate: "0 -6px" }, { translate: "0 0" }], {
        duration: 420,
        easing: EASE_OUT,
      });
    });
}
