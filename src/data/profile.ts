/**
 * プロフィール。Home と About で使う構造化情報。
 * About の文章（考え方等）は src/pages/about.astro に書く。
 */

export interface ExternalLink {
  label: string;
  url: string;
}

export const profile = {
  name: "久米 蒼輝",
  nameEn: "KUME Soki",
  /** Home の冒頭 */
  affiliation: "金沢工業大学 情報工学科4年",
  intro:
    "身近なものに新しい体験を加える開発が好きです。ハッカソンでのチーム開発を中心に、個人開発や技術イベントの企画・運営にも取り組んでいます。",
} as const;

export const socialLinks: ExternalLink[] = [
  { label: "GitHub", url: "https://github.com/Soki0909" },
  { label: "Zenn", url: "https://zenn.dev/9me" },
  { label: "X", url: "https://x.com/9meeeeee" },
  { label: "note", url: "https://note.com/9me" },
  { label: "Mathlog", url: "https://mathlog.info/users/raIAdq0dpjYVwcKxGPieX40gx5n1" },
];

export const education: { period: string; school: string }[] = [
  { period: "2020年4月〜2023年3月", school: "滋賀県立瀬田工業高等学校 電気科" },
  { period: "2023年4月〜", school: "金沢工業大学 工学部 情報工学科" },
  {
    period: "2027年4月〜（予定）",
    school: "金沢工業大学大学院 工学研究科 情報工学専攻 博士前期課程",
  },
];

export const skills: { category: string; items: string[] }[] = [
  {
    category: "言語",
    items: [
      "Python",
      "TypeScript",
      "JavaScript",
      "Kotlin",
      "Java",
      "C",
      "C++",
      "C#",
      "Rust",
      "Dart",
      "MATLAB",
    ],
  },
  {
    category: "アプリ・Web",
    items: [
      "React",
      "Astro",
      "HTML/CSS",
      "Vite",
      "Tailwind CSS",
      "Android",
      "Jetpack Compose",
      "Flutter",
      "Tauri",
      ".NET/WPF",
      "Windows API",
      "Chrome拡張",
      "PWA",
      "Web Audio API",
    ],
  },
  {
    category: "サーバー・通信",
    items: [
      "FastAPI",
      "Django",
      "Node.js",
      "Express",
      "Firebase/Firestore",
      "Cloud Run",
      "Cloudflare Workers",
      "Render",
      "SkyWay",
      "BLE",
      "WebSocket",
      "WebRTC",
      "UDP",
      "MQTT",
      "REST API",
    ],
  },
  {
    category: "AI・画像",
    items: [
      "MediaPipe",
      "OpenCV",
      "Gemini API",
      "EfficientSAM",
      "ONNX Runtime",
      "TensorFlow/Keras",
    ],
  },
  {
    category: "ハードウェア",
    items: ["Raspberry Pi", "ESP32", "ESP-12E", "Arduino", "PlatformIO", "LEGO EV3"],
  },
  { category: "数学・音響・3D", items: ["Manim", "MATLAB", "NumPy", "OpenGL", "Blender"] },
  {
    category: "開発・運営",
    items: [
      "Git/GitHub",
      "Playwright",
      "Vitest",
      "Slack",
      "Notion",
      "Canva",
      "Claude Code",
      "Codex",
    ],
  },
];

/**
 * 作品の tech にあるが、About の技術一覧には載せないもの（設計の考え方、小さなライブラリ、
 * 上の技術の一部の機能など）。作品に新しい技術を書いたら、上の skills に足すか、ここに足す。
 * どちらにもないと単体テスト（tests/unit/skills.test.ts）が失敗する。
 */
export const unlistedTech: string[] = [
  "MVVM",
  "Clean Architecture",
  "Manifest V3",
  "Media3 ExoPlayer",
  "ArUco",
  "One Euro Filter",
  "Pillow",
  "Pydantic",
  "pdfplumber",
  "GLUT",
  "miniaudio",
  "SVG",
  "AivisSpeech",
  "WebView2",
  "xterm.js",
  "Tailscale",
  "MCP",
  "Agent Skills",
  "WebGL",
  "Web Worker",
];

/**
 * 学修（About の「学修・資格」。見出しと内容の 2 列で並べる）。
 * 内容は体言止めにそろえ、句点を付けない（資格・検定の一覧と同じ書き方）
 */
export const academics: { label: string; text: string }[] = [
  { label: "成績", text: "GPA 3.70、学科2位、学長褒賞16個、修得単位189（2026年11月時点）" },
  {
    label: "奨学生",
    text: "入学時から、金沢工業大学の特別奨学生（リーダーシップアワード生）のスカラーシップフェロー。学費が国立大学と同じ水準になるよう給付を受ける制度で、毎年の継続審査を経て継続中",
  },
  {
    label: "卒業研究",
    text: "「アイデア創出型グループワークにおける成果物と個人活動の時系列データの関係」（山本知仁研究室）",
  },
  {
    label: "数学",
    text: "学部2年までに、大学の数学に関する科目・講座をすべて受講。EMaTの全4分野で偏差値60以上",
  },
  { label: "副専攻", text: "メディア情報学科のサブメジャーで、音響・メディア表現を学修中" },
  { label: "研究室体験", text: "nand2tetrisでコンピュータの仕組みを学習" },
  {
    label: "教職課程",
    text: "中学校教諭一種免許状（数学）、高等学校教諭一種免許状（数学・工業・情報）を2027年3月に取得見込み",
  },
];

export const qualifications: string[] = [
  "情報技術検定1級",
  "実用数学技能検定準1級",
  "ITパスポート",
  "第二種電気工事士",
  "3級電子機器組立て技能士",
];

export const likes = "Beatbox、ルービックキューブなどの立体パズル、PC操作の効率化、数学";
