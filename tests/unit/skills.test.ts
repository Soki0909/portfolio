import { expect, test } from "vitest";
import { techMatches, worksUsing } from "../../src/lib/skills";

test("完全一致・併記・接頭一致", () => {
  expect(techMatches("Kotlin", "Kotlin")).toBe(true);
  expect(techMatches("TensorFlow/Keras", "Keras")).toBe(true);
  expect(techMatches(".NET/WPF", "WPF")).toBe(true);
  expect(techMatches("Firebase", "Firebase Auth")).toBe(true);
  expect(techMatches("BLE", "BLE GATT")).toBe(true);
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
