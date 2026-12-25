import { describe, expect, it } from "vitest";
import { buildCsp, inlineScripts, sha256 } from "../../integrations/security-headers";

describe("CSP に入れるインラインスクリプト（#228）", () => {
  it("実行されるものだけを拾い、外部ファイルとデータは除く", () => {
    const html = [
      "<script>a()</script>",
      '<script type="module">b()</script>',
      '<script type="speculationrules">{"prerender":[]}</script>',
      '<script type="module" src="/x.js"></script>',
      '<script type="application/json" id="d">{"x":1}</script>',
    ].join("");
    expect(inlineScripts(html)).toEqual(["a()", "b()", '{"prerender":[]}']);
  });

  it("ハッシュはブラウザと同じ形（本文そのままの SHA-256 を base64）", () => {
    expect(sha256("")).toBe("'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='");
  });

  it("script-src は自サイト・アクセス解析の配信元・ハッシュだけで、unsafe を含まない", () => {
    const csp = buildCsp([sha256("a"), sha256("a")]);
    const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(script.split(" ")).toEqual([
      "script-src",
      "'self'",
      "https://static.cloudflareinsights.com",
      sha256("a"),
    ]);
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });
});
