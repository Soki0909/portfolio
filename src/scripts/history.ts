/**
 * History の操作（プログレッシブエンハンスメント）。JS が動かない場合は全項目を表示したまま。
 * - 絞り込み：「絞り込む」ボタンでポップアップを開き、分類（作品・活動・受賞・発表）と期間（年）を選ぶ。
 *   状態は URL（?show=work,award&from=2025&to=2026）に保持し、直接アクセス・再読み込みで再現する。
 *   以前の ?lane= は新しい分類に読み替え、?range= は無視する
 * - ?focus=works/screact：その作品・活動の棒と出来事を強調し、その位置へ移動する
 * - 棒・出来事にポインターやフォーカスが乗ると、同じ作品・活動の棒と出来事を強調する。
 *   出来事の行を押すと強調を固定する（もう一度押すと解除）
 * - 年の章が画面に入ると、棒が始まりから伸びる
 */
import { groupOfLane, type Group } from "../lib/history";
import { LANE_KEYS, type LaneKey } from "../data/lanes";

const GROUP_KEYS: Group[] = ["work", "act", "award"];
const GROUP_LABEL: Record<Group, string> = { work: "作品", act: "活動", award: "受賞・発表" };
const RELATED = "is-related";

interface State {
  show: Set<Group>;
  from: number;
  to: number;
}

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/"/g, '\\"');
}

/** 絞り込みの切り替えを View Transitions でつなぐ（ページ全体を短く重ねて切り替える） */
function withTransition(update: () => void): void {
  const doc = document as Document & {
    startViewTransition?: (arg: { update: () => void; types: string[] }) => {
      finished: Promise<void>;
    };
  };
  if (!doc.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  try {
    doc.startViewTransition({ update, types: ["filter"] });
  } catch {
    update();
  }
}

export function initHistory(): void {
  const root = document.querySelector<HTMLElement>("[data-history]");
  const toolbar = document.querySelector<HTMLElement>("[data-history-toolbar]");
  const dialog = document.querySelector<HTMLDialogElement>("[data-history-dialog]");
  const form = document.querySelector<HTMLFormElement>("[data-history-form]");
  if (!root || !toolbar || !dialog || !form) return;

  const stateText = document.querySelector<HTMLElement>("[data-history-state]");
  const empty = document.querySelector<HTMLElement>("[data-history-empty]");
  const years = [...root.querySelectorAll<HTMLElement>(".year[data-year]")];
  const yearNums = years.map((y) => Number(y.dataset.year));
  const minYear = Math.min(...yearNums);
  const maxYear = Math.max(...yearNums);
  const checks = [...form.querySelectorAll<HTMLInputElement>('input[name="show"]')];
  const fromSel = form.querySelector<HTMLSelectElement>('select[name="from"]')!;
  const toSel = form.querySelector<HTMLSelectElement>('select[name="to"]')!;

  // 固定ヘッダーの高さ（絞り込みの帯と年の見出しを、その下に止める）
  const header = document.querySelector<HTMLElement>(".site-header");
  const setHeaderH = () =>
    document.documentElement.style.setProperty("--header-h", `${header?.offsetHeight ?? 0}px`);
  setHeaderH();
  addEventListener("resize", setHeaderH, { passive: true });

  // ---------- 状態と URL ----------
  const read = (): State => {
    const p = new URLSearchParams(location.search);
    const show = new Set<Group>();
    for (const v of (p.get("show") ?? "").split(","))
      if ((GROUP_KEYS as string[]).includes(v)) show.add(v as Group);
    // 以前の ?lane=dev,award を読み替える
    for (const v of (p.get("lane") ?? "").split(","))
      if ((LANE_KEYS as string[]).includes(v)) show.add(groupOfLane(v as LaneKey));
    const num = (v: string | null, d: number) => {
      const n = Number(v);
      return v && Number.isInteger(n) ? Math.min(maxYear, Math.max(minYear, n)) : d;
    };
    let from = num(p.get("from"), minYear);
    let to = num(p.get("to"), maxYear);
    if (from > to) [from, to] = [to, from];
    return { show: show.size > 0 ? show : new Set(GROUP_KEYS), from, to };
  };

  const write = (s: State) => {
    const p = new URLSearchParams(location.search);
    p.delete("lane");
    p.delete("range");
    if (s.show.size === GROUP_KEYS.length) p.delete("show");
    else p.set("show", GROUP_KEYS.filter((g) => s.show.has(g)).join(","));
    if (s.from === minYear) p.delete("from");
    else p.set("from", String(s.from));
    if (s.to === maxYear) p.delete("to");
    else p.set("to", String(s.to));
    const q = p.toString();
    history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}${location.hash}`);
  };

  const describe = (s: State) => {
    const period =
      s.from === minYear && s.to === maxYear
        ? "すべての期間"
        : s.from === s.to
          ? `${s.from}年`
          : s.to === maxYear
            ? `${s.from}年から`
            : `${s.from}〜${s.to}年`;
    const groups =
      s.show.size === GROUP_KEYS.length
        ? "すべての分類"
        : GROUP_KEYS.filter((g) => s.show.has(g))
            .map((g) => GROUP_LABEL[g])
            .join("・");
    return `${period}／${groups}`;
  };

  const apply = (s: State) => {
    let anyYear = false;
    for (const sec of years) {
      const y = Number(sec.dataset.year);
      const inRange = y >= s.from && y <= s.to;
      let visible = false;
      for (const lane of sec.querySelectorAll<HTMLElement>(".lane[data-group]")) {
        lane.hidden = !s.show.has(lane.dataset.group as Group);
        if (!lane.hidden) visible = true;
      }
      const chart = sec.querySelector<HTMLElement>(".chart");
      if (chart) chart.hidden = !visible;
      for (const ev of sec.querySelectorAll<HTMLElement>(".ev[data-group]")) {
        ev.hidden = !s.show.has(ev.dataset.group as Group);
        if (!ev.hidden) visible = true;
      }
      const events = sec.querySelector<HTMLElement>(".events");
      if (events) events.hidden = ![...events.children].some((c) => !(c as HTMLElement).hidden);
      sec.hidden = !inRange || !visible;
      document
        .querySelector<HTMLElement>(`[data-year-link="${y}"]`)
        ?.toggleAttribute("hidden", sec.hidden);
      if (!sec.hidden) anyYear = true;
    }
    if (empty) empty.hidden = anyYear;
    if (stateText) stateText.textContent = describe(s);
    toolbar.classList.toggle(
      "is-filtered",
      s.show.size < GROUP_KEYS.length || s.from !== minYear || s.to !== maxYear,
    );
  };

  const fill = (s: State) => {
    for (const c of checks) c.checked = s.show.has(c.value as Group);
    fromSel.value = String(s.from);
    toSel.value = String(s.to);
  };

  const fromForm = (): State => {
    const show = new Set(checks.filter((c) => c.checked).map((c) => c.value as Group));
    let from = Number(fromSel.value);
    let to = Number(toSel.value);
    if (from > to) [from, to] = [to, from];
    return { show: show.size > 0 ? show : new Set(GROUP_KEYS), from, to };
  };

  let state = read();
  apply(state);
  toolbar.hidden = false;

  // ---------- ポップアップ ----------
  document.querySelector("[data-history-open]")?.addEventListener("click", () => {
    fill(state);
    dialog.showModal();
  });
  // 枠の外（背景）を押したら閉じる
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  for (const b of form.querySelectorAll<HTMLButtonElement>("[data-preset-from]")) {
    b.addEventListener("click", () => {
      fromSel.value = b.dataset.presetFrom!;
      toSel.value = b.dataset.presetTo!;
    });
  }
  form.querySelector("[data-history-reset]")?.addEventListener("click", () => {
    fill({ show: new Set(GROUP_KEYS), from: minYear, to: maxYear });
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const next = fromForm();
    dialog.close();
    state = next;
    write(state);
    withTransition(() => apply(state));
  });

  // ---------- 強調 ----------
  const all = () => [...root.querySelectorAll<HTMLElement>(".bar-row[data-ref], .ev[data-ref]")];
  let pinned: string | undefined;
  const highlight = (ref: string | undefined) => {
    root.classList.toggle("is-highlighting", Boolean(ref));
    for (const el of all()) el.classList.toggle(RELATED, Boolean(ref) && el.dataset.ref === ref);
  };
  const refAt = (t: EventTarget | null) =>
    t instanceof Element
      ? t.closest<HTMLElement>("[data-ref]")?.dataset.ref || undefined
      : undefined;

  root.addEventListener("pointerover", (e) => {
    if ((e as PointerEvent).pointerType !== "mouse" || pinned) return;
    highlight(refAt(e.target));
  });
  root.addEventListener("pointerleave", () => {
    if (!pinned) highlight(undefined);
  });
  root.addEventListener("focusin", (e) => {
    if (!pinned) highlight(refAt(e.target));
  });
  // 出来事の行（リンク以外）を押すと、同じ作品・活動の棒と出来事を強調したままにする
  root.addEventListener("click", (e) => {
    const t = e.target as Element;
    if (t.closest("a")) return;
    const ev = t.closest<HTMLElement>(".ev[data-ref]");
    if (!ev) return;
    const ref = ev.dataset.ref!;
    pinned = pinned === ref ? undefined : ref;
    highlight(pinned);
  });

  // ---------- ?focus= ----------
  const banner = document.querySelector<HTMLElement>("[data-history-focus]");
  const focusRef = new URLSearchParams(location.search).get("focus");
  if (focusRef && banner) {
    const first = root.querySelector<HTMLElement>(`.bar-row[data-ref="${cssEscape(focusRef)}"]`);
    if (first) {
      pinned = focusRef;
      highlight(focusRef);
      const text = banner.querySelector("[data-history-focus-text]");
      if (text)
        text.textContent = `「${first.querySelector(".bar-title")?.firstChild?.textContent?.trim() ?? ""}」を強調しています`;
      banner.hidden = false;
      first.closest(".year")?.scrollIntoView({ block: "start" });
      banner.querySelector("[data-history-focus-clear]")?.addEventListener("click", () => {
        pinned = undefined;
        highlight(undefined);
        banner.hidden = true;
        const p = new URLSearchParams(location.search);
        p.delete("focus");
        const q = p.toString();
        history.replaceState(null, "", `${location.pathname}${q ? `?${q}` : ""}`);
      });
    }
  }

  // ---------- 棒が伸びる ----------
  const charts = [...root.querySelectorAll<HTMLElement>(".chart")];
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    charts.forEach((c) => io.observe(c));
  } else {
    charts.forEach((c) => c.classList.add("is-in"));
  }
}
