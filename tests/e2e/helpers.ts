import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ids = (dir: string) =>
  readdirSync(fileURLToPath(new URL(`../../src/content/${dir}`, import.meta.url)))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3));

export const workIds = ids("works");
export const activityIds = ids("activities");

export const basicPages = [
  "/",
  "/home",
  "/works",
  "/activities",
  "/about",
  "/articles",
  "/history",
];
export const allPages = [
  ...basicPages,
  ...workIds.map((id) => `/works/${id}`),
  ...activityIds.map((id) => `/activities/${id}`),
];
