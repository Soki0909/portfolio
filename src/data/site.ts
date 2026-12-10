/** サイト全体の設定 */
export const site = {
  /** サイト全体で使う名前。本名は About にだけ書く（#186） */
  name: "kume",
  /** 入口（/）のタイトル。ほかのページは「ページ名 — kume」 */
  title: "kume — Portfolio",
  description:
    "金沢工業大学 情報工学科の kume のポートフォリオ。作品と活動、受賞、これまでの歩みをまとめています。",
  /**
   * 公開前は false にして検索エンジンにインデックスさせない（noindex は認証ではない）。
   * 本番公開時に true にする（#20）。
   */
  indexable: false,
  /** 画像の代わりに比率付きの枠を表示する（白黒ワイヤーフレーム段階） */
  showImagePlaceholders: true,
} as const;

/**
 * ナビの順番：作ったもの（Works）→ 取り組んだこと（Activities）→
 * それらを時系列で横断する History → 書いたもの（Articles）→ 本人について（About）。
 * Home へはヘッダーのロゴで戻る（ナビには置かない。#224）。入口（/）へは、メニューの「最初のページへ」と
 * フッターの大きなロゴから戻る。ja はスマホのメニューで添える日本語（各ページの見出しの副題と同じ）。
 */
export const nav = [
  { key: "works", label: "Works", ja: "作品", href: "/works" },
  { key: "activities", label: "Activities", ja: "活動", href: "/activities" },
  { key: "history", label: "History", ja: "これまでの歩み", href: "/history" },
  { key: "articles", label: "Articles", ja: "記事・発表", href: "/articles" },
  { key: "about", label: "About", ja: "プロフィール", href: "/about" },
] as const;

export type NavKey = (typeof nav)[number]["key"];

/** フッターのページの一覧（サイトの地図として Home も並べる） */
export const footerNav = [{ label: "Home", href: "/home" }, ...nav] as const;
