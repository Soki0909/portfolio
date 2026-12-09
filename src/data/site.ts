/** サイト全体の設定 */
export const site = {
  /** サイト全体で使う名前。本名は About にだけ書く（#186） */
  name: "kume",
  /** 入口（/）のタイトル。ほかのページは「ページ名 — kume」 */
  title: "kume — Portfolio",
  description: "kume のポートフォリオ。金沢工業大学 情報工学科。作品、活動、受賞、これまでの歩み。",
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
 * ロゴは入口（/）へ戻る。ja はスマホのメニューで添える日本語（各ページの見出しの副題と同じ）。
 */
export const nav = [
  { key: "home", label: "Home", ja: "トップ", href: "/home" },
  { key: "works", label: "Works", ja: "作品", href: "/works" },
  { key: "activities", label: "Activities", ja: "活動", href: "/activities" },
  { key: "history", label: "History", ja: "これまでの歩み", href: "/history" },
  { key: "articles", label: "Articles", ja: "記事・発表", href: "/articles" },
  { key: "about", label: "About", ja: "プロフィール", href: "/about" },
] as const;

export type NavKey = (typeof nav)[number]["key"];
