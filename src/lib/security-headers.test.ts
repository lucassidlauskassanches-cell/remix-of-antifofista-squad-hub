import { describe, expect, it } from "vitest";
import { buildCsp, shouldProtectHost, withSecurityHeaders } from "./security-headers";

describe("cabeçalhos de segurança", () => {
  it("bloqueia o app dentro de frames no domínio publicado", () => {
    const res = withSecurityHeaders(new Request("https://antifofistasquad.app/"), new Response("ok"));
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
  it("libera YouTube, fontes e o backend", () => {
    const csp = buildCsp("https://abc.supabase.co");
    expect(csp).toContain("https://www.youtube-nocookie.com");
    expect(csp).toContain("https://fonts.gstatic.com");
    expect(csp).toContain("wss://abc.supabase.co");
  });
  it("não aplica na prévia do editor", () => {
    expect(shouldProtectHost("id-preview--x.lovable.app")).toBe(false);
  });
});
