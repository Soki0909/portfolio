/**
 * 見出しのキャラクター（components/Buddy.astro）の振る舞い。装飾なので、動かなくても情報は欠けない。
 * - 画面に入ると顔を出す（.is-in。出る動きは CSS）
 * - 目：マウスやペンの位置を追う。スクロールすると、その向きを見てから戻る。近づくと目が少し開く
 * - ときどき瞬きする（画面に見えているあいだだけ）
 * - 押すと跳ねて、持ち物が動く（箱は 90° 回る、時計は針が一周、旗と紙は裏返る、トロフィーは掲げる、手を振る）
 * 動きを減らす設定では、顔を出したまま止めておく。
 */
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const EASE_TURN = "cubic-bezier(0.7, 0, 0.18, 1)";
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";
/** 目が動ける範囲（SVG の単位） */
const LOOK = 1.3;
const NEAR_PX = 96;

interface Buddy {
  el: HTMLElement;
  eyes: SVGGElement;
  hop: SVGGElement;
  item: SVGGElement | null;
  hands: SVGElement | null;
  visible: boolean;
  blinkTimer: number | undefined;
}

export function initBuddies() {
  const els = [...document.querySelectorAll<HTMLElement>("[data-buddy]")];
  if (els.length === 0) return;
  const buddies: Buddy[] = els.map((el) => ({
    el,
    eyes: el.querySelector<SVGGElement>("[data-buddy-eyes]")!,
    hop: el.querySelector<SVGGElement>("[data-buddy-hop]")!,
    item:
      [...el.querySelectorAll<SVGGElement>("[data-buddy-item]")].find(
        (g) => g.childElementCount > 0,
      ) ?? null,
    hands: el.querySelector<SVGElement>("[data-buddy-hands]"),
    visible: false,
    blinkTimer: undefined,
  }));

  if (reduce.matches || !("IntersectionObserver" in window)) {
    for (const b of buddies) b.el.classList.add("is-in");
    return;
  }

  // ---------- 顔を出す・見えているか ----------
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const b = buddies.find((x) => x.el === e.target);
        if (!b) continue;
        b.visible = e.isIntersecting;
        if (e.isIntersecting) {
          b.el.classList.add("is-in");
          scheduleBlink(b);
        } else {
          clearTimeout(b.blinkTimer);
        }
      }
    },
    { rootMargin: "0px 0px -8% 0px" },
  );
  for (const b of buddies) io.observe(b.el);

  // ---------- 目 ----------
  const look = (b: Buddy, x: number, y: number) => {
    b.eyes.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
  };

  let pointer: { x: number; y: number } | undefined;
  let frame = 0;
  const follow = () => {
    frame = 0;
    if (!pointer) return;
    for (const b of buddies) {
      if (!b.visible) continue;
      const r = b.eyes.getBoundingClientRect();
      const dx = pointer.x - (r.left + r.width / 2);
      const dy = pointer.y - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 160);
      look(b, (dx / d) * LOOK * k, (dy / d) * LOOK * k);
      b.el.classList.toggle("is-near", d < NEAR_PX);
    }
  };
  addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      pointer = { x: e.clientX, y: e.clientY };
      if (!frame) frame = requestAnimationFrame(follow);
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    pointer = undefined;
    for (const b of buddies) {
      look(b, 0, 0);
      b.el.classList.remove("is-near");
    }
  });

  // スクロールの向きを見て、止まったら戻る（タッチの画面でも反応する）
  let lastY = scrollY;
  let settle: number | undefined;
  addEventListener(
    "scroll",
    () => {
      const dir = Math.sign(scrollY - lastY);
      lastY = scrollY;
      if (!dir) return;
      for (const b of buddies) if (b.visible) look(b, 0, dir * LOOK);
      clearTimeout(settle);
      settle = window.setTimeout(() => {
        if (pointer) follow();
        else for (const b of buddies) look(b, 0, 0);
      }, 360);
    },
    { passive: true },
  );

  // ---------- 瞬き ----------
  function scheduleBlink(b: Buddy) {
    clearTimeout(b.blinkTimer);
    b.blinkTimer = window.setTimeout(
      () => {
        if (b.visible && document.visibilityState === "visible") {
          for (const r of b.eyes.querySelectorAll("rect"))
            r.animate([{ scale: "1 1" }, { scale: "1 0.12" }, { scale: "1 1" }], {
              duration: 200,
              easing: EASE_IO,
            });
        }
        scheduleBlink(b);
      },
      2600 + Math.random() * 3800,
    );
  }

  // ---------- 押すと跳ねる ----------
  for (const b of buddies) {
    // リンクの中にいても、キャラクターを押したときは移動しない（反応だけ）
    b.hop.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    b.hop.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (b.hop.getAnimations().some((a) => a.playState === "running")) return;
      b.hop.animate(
        [{ translate: "0 0" }, { translate: "0 -7px", offset: 0.45 }, { translate: "0 0" }],
        { duration: 560, easing: EASE_IO },
      );
      for (const r of b.eyes.querySelectorAll("rect"))
        r.animate([{ scale: "1 1" }, { scale: "1 0.35" }, { scale: "1 1" }], {
          duration: 560,
          easing: EASE_IO,
        });
      itemReaction(b);
    });
  }
}

/** 持ち物ごとの反応。回転・裏返しが中心で、弾ませない */
function itemReaction(b: Buddy) {
  const kind = b.el.dataset.buddy;
  const turn = { duration: 720, easing: EASE_TURN };
  if (b.hands) {
    b.hands.animate([{ rotate: "0deg" }, { rotate: "360deg" }], turn);
    return;
  }
  const target = b.el.querySelector<SVGElement>("[data-buddy-flip]") ?? b.item;
  if (!target) return;
  switch (kind) {
    case "box":
      target.animate([{ rotate: "0deg" }, { rotate: "90deg" }], turn);
      break;
    case "question":
      target.animate([{ rotate: "0deg" }, { rotate: "360deg" }], turn);
      break;
    case "wave":
      // 手を振る（上げた腕を 2 回往復させる）
      target.animate(
        [
          { rotate: "-35deg" },
          { rotate: "-75deg" },
          { rotate: "-25deg" },
          { rotate: "-75deg" },
          { rotate: "-35deg" },
        ],
        { duration: 960, easing: EASE_IO },
      );
      break;
    case "flag":
    case "paper":
      target.animate([{ scale: "1 1" }, { scale: "-1 1", offset: 0.5 }, { scale: "1 1" }], turn);
      break;
    default:
      // トロフィーは掲げる、眼鏡は持ち上げる
      target.animate(
        [
          { translate: "0 0" },
          { translate: `0 ${kind === "cup" ? -3.2 : -1.6}px`, offset: 0.4 },
          { translate: "0 0" },
        ],
        { duration: 720, easing: EASE_IO },
      );
  }
}
