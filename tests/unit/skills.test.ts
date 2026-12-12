import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { parse } from "yaml";
import { skills, unlistedTech } from "../../src/data/profile";
import { techMatches, worksUsing } from "../../src/lib/skills";

test("完全一致・併記・接頭一致", () => {
  expect(techMatches("Kotlin", "Kotlin")).toBe(true);
  expect(techMatches("TensorFlow/Keras", "Keras")).toBe(true);
  expect(techMatches(".NET/WPF", "WPF")).toBe(true);
  expect(techMatches("Firebase", "Firebase Auth")).toBe(true);
  expect(techMatches("BLE", "BLE GATT")).toBe(true);
  expect(techMatches("EfficientSAM", "EfficientSAM-Ti")).toBe(true);
});

test("別の技術には一致しない", () => {
  expect(techMatches("C", "C#")).toBe(false);
  expect(techMatches("Java", "JavaScript")).toBe(false);
  expect(techMatches("React", "React Router")).toBe(true);
});

test("技術一覧に対応する作品", () => {
  const works = [
    { ref: "works/a", title: "A", href: "/works/a", tech: ["MQTT", "Python"] },
    { ref: "works/b", title: "B", href: "/works/b", tech: ["WebRTC"] },
    { ref: "works/c", title: "C", href: "/works/c", tech: ["Rust"] },
  ];
  expect(worksUsing(["MQTT", "WebRTC"], works).map((w) => w.ref)).toEqual(["works/a", "works/b"]);
});

test("作品・活動の技術は、About の技術一覧か、載せないものの一覧のどちらかにある", () => {
  const root = fileURLToPath(new URL("../../src/content", import.meta.url));
  const listed = skills.flatMap((s) => s.items);
  const missing: string[] = [];
  for (const dir of ["works", "activities"])
    for (const f of readdirSync(join(root, dir)).filter((f) => f.endsWith(".md"))) {
      const m = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(root, dir, f), "utf8"));
      const tech = ((m && (parse(m[1]!) as { tech?: string[] }).tech) ?? []) as string[];
      for (const t of tech)
        if (!listed.some((s) => techMatches(s, t)) && !unlistedTech.includes(t))
          missing.push(`${dir}/${f}: ${t}`);
    }
  expect(missing, "src/data/profile.ts の skills か unlistedTech に足す").toEqual([]);
});
