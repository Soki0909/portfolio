/** サイト全体の設定 */
export const site = {
  name: "久米 蒼輝 / KUME Soki",
  shortName: "久米 蒼輝",
  description:
    "久米 蒼輝（KUME Soki）のポートフォリオ。金沢工業大学 情報工学科。作品、活動、受賞、これまでの歩み。",
  /**
   * 公開前は false にして検索エンジンにインデックスさせない（noindex は認証ではない）。
   * 本番公開時に true にする（#20）。
   */
  indexable: false,
  /** 画像の代わりに比率付きの枠を表示する（白黒ワイヤーフレーム段階） */
  showImagePlaceholders: true,
} as const;

/**
 * ナビの順番：本編の入口（Home）→ 作ったもの（Works）→ 取り組んだこと（Activities）→
 * それらを時系列で横断する History → 書いたもの（Articles）→ 本人について（About）。
 * ロゴは入口（/）へ戻る。
 */
export const nav = [
  { key: "home", label: "Home", href: "/home" },
  { key: "works", label: "Works", href: "/works" },
  { key: "activities", label: "Activities", href: "/activities" },
  { key: "history", label: "History", href: "/history" },
  { key: "articles", label: "Articles", href: "/articles" },
  { key: "about", label: "About", href: "/about" },
] as const;

export type NavKey = (typeof nav)[number]["key"];
