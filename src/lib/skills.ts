/**
 * About の技術一覧と、作品で実際に使った技術の対応づけ（純粋関数）。
 * 熟練度は推測せず、「どの作品で使ったか」だけを示す。
 */

export interface WorkTech {
  ref: string;
  title: string;
  href: string;
  tech: readonly string[];
}

const norm = (s: string) => s.toLowerCase().trim();

/**
 * 技術名が作品の技術と一致するか。
 * "TensorFlow/Keras" のような併記は分けて比べ、"Firebase" は "Firebase Auth"、"EfficientSAM" は "EfficientSAM-Ti" のような
 * 語単位の接頭一致も認める（"Java" と "JavaScript" は別）。
 */
export function techMatches(skill: string, workTech: string): boolean {
  const w = norm(workTech);
  return skill
    .split("/")
    .map(norm)
    .filter(Boolean)
    .some((s) => w === s || w.startsWith(`${s} `) || w.startsWith(`${s}-`));
}

/** 技術の一覧に対応する作品（重複なし、works の順） */
export function worksUsing(skills: readonly string[], works: readonly WorkTech[]): WorkTech[] {
  return works.filter((w) => w.tech.some((t) => skills.some((s) => techMatches(s, t))));
}
