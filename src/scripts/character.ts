/**
 * キャラクターの表示・非表示の切り替え（components/CharacterSwitch.astro、#264）。
 * 押すたびに表示⇔非表示が替わる。既定は表示。消したときだけ保存する。
 * 描画の前の適用は character.inline.js（window.__kumeCharacter）、動きの停止と再開は companion.ts（kume-character イベント）。
 */
const KEY = "kume-character";

declare global {
  interface Window {
    __kumeCharacter?: () => void;
  }
}

/** キャラクターを表示しているか */
export const characterOn = (): boolean => document.documentElement.dataset.character !== "off";

const sync = () => {
  const on = characterOn();
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-character-button]")) {
    b.setAttribute("aria-pressed", String(on));
  }
};

export function toggleCharacter(): void {
  const next = !characterOn();
  try {
    if (next) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "off");
  } catch {
    // 保存できないときは、このページだけに当てる
    if (next) delete document.documentElement.dataset.character;
    else document.documentElement.dataset.character = "off";
    dispatchEvent(new Event("kume-character"));
    return;
  }
  window.__kumeCharacter?.();
}

export function initCharacterSwitch(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-character-button]")) {
    b.addEventListener("click", toggleCharacter);
  }
  addEventListener("kume-character", sync);
  sync();
}
