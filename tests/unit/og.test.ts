import { describe, expect, it } from "vitest";
import { sitemapXml } from "../../integrations/sitemap";
import { publicPath } from "../../src/lib/og";

describe("canonical と og:url のパス（#229）", () => {
  it("ビルドの .html を外し、入口は / にする", () => {
    expect(publicPath("/home.html")).toBe("/home");
    expect(publicPath("/works/recooplay.html")).toBe("/works/recooplay");
    expect(publicPath("/index.html")).toBe("/");
    expect(publicPath("/")).toBe("/");
    expect(publicPath("/about")).toBe("/about");
  });
});

describe("sitemap.xml（#229）", () => {
  it("配信の URL を並べる", () => {
    const xml = sitemapXml("https://example.com", ["/works", "/"]);
    expect(xml).toContain("<loc>https://example.com/</loc>");
    expect(xml).toContain("<loc>https://example.com/works</loc>");
    expect(xml.indexOf("example.com/<")).toBeLessThan(xml.indexOf("/works<"));
  });
});
