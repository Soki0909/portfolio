/**
 * History の操作（プログレッシブエンハンスメント）。
 * - 分類の絞り込み：状態を URL（?lane=dev,award）に保持し、直接アクセス・再読み込みで再現する
 * - ?focus=works/screact：その作品・活動の項目を強調して年表の位置へ移動する
 * - ホバー・フォーカスで同じ作品・活動の項目（期間・出来事・チャート）を強調する
 * - 期間チャートの表示範囲（全期間／前年から／今年）：URL（?range=2026）に保持する
 * - 期間チャートの点（出来事）を押す・タップすると、チャートの下に内容を表示する（ホバーに頼らない）
 * JS が動かない場合は絞り込み UI・範囲の切り替えを出さず、全項目・全期間を表示したままにする。
 */
import { LANE_KEYS, type LaneKey } from "../data/lanes";

const RELATED = "is-related";
const FOCUSED = "is-focused";

function parseLanes(params: URLSearchParams): Set<LaneKey> {
  const raw = params.get("lane");
  if (!raw) return new Set(LANE_KEYS);
  const picked = raw.split(",").filter((v): v is LaneKey => (LANE_KEYS as string[]).includes(v));
  return new Set(picked.length > 0 ? picked : LANE_KEYS);
}

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(value) : value.replace(/"/g, '\\"');
}

/**
 * 絞り込みの切り替えを View Transitions でつなぐ（残る項目は新しい位置へ滑り、現れる項目は薄く現れる）。
 * 対応していないブラウザや、動きを減らす設定ではそのまま切り替える。
 */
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
  const root = document.documentElement;
  root.classList.add("is-filtering");
  try {
    doc
      .startViewTransition({ update, types: ["filter"] })
      .finished.finally(() => root.classList.remove("is-filtering"));
  } catch {
    root.classList.remove("is-filtering");
    update();
  }
}

/** 期間チャートの表示範囲。位置は CSS 変数（--v0, --vspan）で計算する */
function initRanges(): void {
  const group = document.querySelector<HTMLElement>("[data-history-ranges]");
  const chart = document.querySelector<HTMLElement>("[data-history-chart-body]");
  if (!group || !chart) return;
  const buttons = [...group.querySelectorAll<HTMLButtonElement>("button[data-range]")];
  const rows = [...chart.querySelectorAll<HTMLElement>(".row[data-s]")];
  const ticks = [...chart.querySelectorAll<HTMLElement>(".tick[data-p]")];

  const apply = (key: string): void => {
    const button = buttons.find((b) => b.dataset["range"] === key) ?? buttons[0];
    if (!button) return;
    const start = Number(button.dataset["start"]);
    const end = Number(button.dataset["end"]);
    chart.style.setProperty("--v0", String(start));
    chart.style.setProperty("--vspan", String(end - start));
    chart.dataset["zoom"] = button === buttons[0] ? "all" : end - start > 12 ? "multi" : "year";
    for (const b of buttons) b.setAttribute("aria-pressed", String(b === button));
    // 範囲と重ならない期間の行は隠す
    for (const row of rows) {
      const s = Number(row.dataset["s"]);
      const e = Number(row.dataset["e"]);
      row.classList.toggle("is-out", e <= start || s >= end);
    }
    for (const tick of ticks) {
      const p = Number(tick.dataset["p"]);
      tick.classList.toggle("is-out", p < start || p >= end);
    }
  };

  group.hidden = false;
  group.addEventListener("click", (event) => {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>("button[data-range]")
        : null;
    if (!button) return;
    const key = button.dataset["range"] ?? "all";
    apply(key);
    const url = new URL(location.href);
    if (button === buttons[0]) url.searchParams.delete("range");
    else url.searchParams.set("range", key);
    history.replaceState(history.state, "", url);
  });
  apply(new URLSearchParams(location.search).get("range") ?? "all");
}

/**
 * 出来事の点を押したときの表示。点が近くに重なる場合に備え、同じ分類の行で
 * 押した点と1か月以内にある出来事をまとめて出す。もう一度押すか「閉じる」で消す。
 */
function initMarks(): void {
  const panel = document.querySelector<HTMLElement>("[data-history-mark-info]");
  const list = panel?.querySelector<HTMLElement>("[data-history-mark-list]");
  if (!panel || !list) return;
  let selected: HTMLButtonElement | undefined;

  const close = (): void => {
    selected?.setAttribute("aria-pressed", "false");
    selected = undefined;
    panel.hidden = true;
  };

  const show = (mark: HTMLButtonElement): void => {
    selected?.setAttribute("aria-pressed", "false");
    selected = mark;
    mark.setAttribute("aria-pressed", "true");
    const s = Number(mark.dataset["s"]);
    const row = mark.closest(".track");
    const near = [...(row?.querySelectorAll<HTMLButtonElement>("button.mark") ?? [mark])].filter(
      (m) => Math.abs(Number(m.dataset["s"]) - s) < 1,
    );
    list.replaceChildren(
      ...near.map((m) => {
        const li = document.createElement("li");
        const date = document.createElement("span");
        date.className = "mark-date";
        date.textContent = m.dataset["date"] ?? "";
        const link = document.createElement("a");
        link.href = m.dataset["href"] ?? "#";
        link.textContent = m.dataset["title"] ?? "";
        li.append(date, link);
        return li;
      }),
    );
    panel.hidden = false;
  };

  document.addEventListener("click", (event) => {
    const mark =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>("button.mark")
        : null;
    if (!mark) return;
    if (mark === selected) close();
    else show(mark);
  });
  panel.querySelector("[data-history-mark-close]")?.addEventListener("click", close);
}

export function initHistory(): void {
  initRanges();
  initMarks();
  const form = document.querySelector<HTMLFormElement>("[data-history-filters]");
  if (!form) return;
  const checkboxes = [...form.querySelectorAll<HTMLInputElement>('input[name="lane"]')];
  const status = document.querySelector<HTMLElement>("[data-history-status]");
  const empty = document.querySelector<HTMLElement>("[data-history-empty]");
  const laneItems = [
    ...document.querySelectorAll<HTMLElement>(".entry[data-lane], .lane[data-lane]"),
  ];
  const years = [...document.querySelectorAll<HTMLElement>("section.year")];
  const yearLinks = [...document.querySelectorAll<HTMLAnchorElement>('.years a[href^="#y"]')];

  function apply(lanes: Set<LaneKey>): void {
    for (const cb of checkboxes) cb.checked = lanes.has(cb.value as LaneKey);
    for (const el of laneItems) el.hidden = !lanes.has(el.dataset["lane"] as LaneKey);
    let visibleTotal = 0;
    for (const year of years) {
      const visible = year.querySelectorAll(".entry:not([hidden])").length;
      visibleTotal += visible;
      year.hidden = visible === 0;
      const link = yearLinks.find((a) => a.hash === `#y${year.dataset["year"]}`);
      link?.parentElement?.toggleAttribute("hidden", visible === 0);
    }
    if (empty) empty.hidden = visibleTotal > 0;
    if (status) {
      status.textContent =
        lanes.size === LANE_KEYS.length ? `全 ${visibleTotal} 件` : `${visibleTotal} 件を表示中`;
    }
  }

  function writeUrl(lanes: Set<LaneKey>): void {
    const url = new URL(location.href);
    if (lanes.size === LANE_KEYS.length) url.searchParams.delete("lane");
    else url.searchParams.set("lane", LANE_KEYS.filter((k) => lanes.has(k)).join(","));
    // 絞り込みのたびに履歴を増やさない（戻る操作は前のページへ戻る）
    history.replaceState(history.state, "", url);
  }

  form.hidden = false;
  form.addEventListener("change", () => {
    const lanes = new Set(checkboxes.filter((c) => c.checked).map((c) => c.value as LaneKey));
    const next = lanes.size > 0 ? lanes : new Set(LANE_KEYS);
    withTransition(() => apply(next));
    writeUrl(next);
  });
  form.querySelector("[data-history-reset]")?.addEventListener("click", () => {
    const all = new Set(LANE_KEYS);
    withTransition(() => apply(all));
    writeUrl(all);
  });
  form.addEventListener("submit", (e) => e.preventDefault());

  const params = new URLSearchParams(location.search);
  apply(parseLanes(params));

  // 関連項目の強調
  const byRef = (ref: string) =>
    document.querySelectorAll<HTMLElement>(`[data-ref="${cssEscape(ref)}"]`);
  // ホバー由来とフォーカス由来を別に持ち、ホバーを優先する。
  // （スクロール等でポインター下の要素が変わっても、キーボードのフォーカスによる強調は消えない）
  let current: string | undefined;
  let hoverRef: string | undefined;
  let focusRef: string | undefined;
  const update = () => {
    const ref = hoverRef ?? focusRef;
    if (ref === current) return;
    if (current) for (const el of byRef(current)) el.classList.remove(RELATED);
    current = ref;
    if (ref) for (const el of byRef(ref)) el.classList.add(RELATED);
  };
  const refFrom = (target: EventTarget | null) =>
    target instanceof Element
      ? target.closest<HTMLElement>("[data-ref]")?.dataset["ref"]
      : undefined;
  document.addEventListener("pointerover", (e) => {
    hoverRef = refFrom(e.target);
    update();
  });
  document.documentElement.addEventListener("pointerleave", () => {
    hoverRef = undefined;
    update();
  });
  document.addEventListener("focusin", (e) => {
    focusRef = refFrom(e.target);
    update();
  });
  document.addEventListener("focusout", () => {
    focusRef = undefined;
    update();
  });

  // ?focus=
  const focus = params.get("focus");
  const banner = document.querySelector<HTMLElement>("[data-history-focus]");
  if (focus && banner) {
    const targets = [...byRef(focus)];
    if (targets.length > 0) {
      for (const el of targets) el.classList.add(FOCUSED);
      const label = targets
        .find((el) => el.matches(".row"))
        ?.querySelector(".row-label")?.textContent;
      const text = banner.querySelector("[data-history-focus-text]");
      if (text) text.textContent = `「${label ?? focus}」の項目を強調しています。`;
      banner.hidden = false;
      const first = targets.find((el) => el.matches(".entry:not([hidden])"));
      first?.scrollIntoView({ block: "center" });
      banner.querySelector("[data-history-focus-clear]")?.addEventListener("click", () => {
        for (const el of targets) el.classList.remove(FOCUSED);
        banner.hidden = true;
        const url = new URL(location.href);
        url.searchParams.delete("focus");
        history.replaceState(history.state, "", url);
      });
    }
  }

  // スマホではチャートを畳んで年表を先に見せる（開けばチャートも見られる）
  const chart = document.querySelector<HTMLDetailsElement>("[data-history-chart]");
  if (chart && window.matchMedia("(max-width: 40rem)").matches) chart.open = false;
}
