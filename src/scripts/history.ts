/**
 * History の操作（プログレッシブエンハンスメント）。
 * - 分類の絞り込み：状態を URL（?lane=dev,award）に保持し、直接アクセス・再読み込みで再現する
 * - ?focus=works/screact：その作品・活動の項目とレールを強調し、その位置へ移動する
 * - ホバー・フォーカスで同じ作品・活動の項目・レール・点を強調する
 * JS が動かない場合は絞り込み UI を出さず、全項目を表示したままにする。
 * 以前の ?range= は無視する（表示は壊れない）。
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

export function initHistory(): void {
  const form = document.querySelector<HTMLFormElement>("[data-history-filters]");
  if (!form) return;
  const checkboxes = [...form.querySelectorAll<HTMLInputElement>('input[name="lane"]')];
  const status = document.querySelector<HTMLElement>("[data-history-status]");
  const empty = document.querySelector<HTMLElement>("[data-history-empty]");
  const graph = document.querySelector<HTMLElement>("[data-history-graph]");
  const laneItems = [...document.querySelectorAll<HTMLElement>(".entry[data-lane]")];
  const years = [...document.querySelectorAll<HTMLElement>(".yr[data-year]")];
  const yearLinks = [...document.querySelectorAll<HTMLAnchorElement>('.years a[href^="#y"]')];

  function apply(lanes: Set<LaneKey>): void {
    for (const cb of checkboxes) cb.checked = lanes.has(cb.value as LaneKey);
    for (const el of laneItems) el.hidden = !lanes.has(el.dataset["lane"] as LaneKey);
    graph?.setAttribute("data-hide", LANE_KEYS.filter((k) => !lanes.has(k)).join(" "));
    let visibleTotal = 0;
    for (const year of years) {
      const visible = laneItems.filter(
        (el) => !el.hidden && el.dataset["year"] === year.dataset["year"],
      ).length;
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
        .find((el) => el.matches(".entry.is-period"))
        ?.querySelector(".t")
        ?.textContent?.trim();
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
}
