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

export const nav = [
  { key: "works", label: "Works", href: "/works" },
  { key: "activities", label: "Activities", href: "/activities" },
  { key: "about", label: "About", href: "/about" },
  { key: "articles", label: "Articles", href: "/articles" },
  { key: "history", label: "History", href: "/history" },
] as const;

export type NavKey = (typeof nav)[number]["key"] | "home";
