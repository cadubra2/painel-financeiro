import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/p/[token]/route";

// Token de teste gerado na hora: nunca o de verdade.
const TOKEN = randomBytes(32).toString("base64url");

function abrir(candidato: string) {
  const ctx = { params: Promise.resolve({ token: candidato }) } as RouteContext<"/p/[token]">;
  return GET(new Request(`https://painel.test/p/${candidato}`), ctx);
}

describe("/p/<token>: a porta do link secreto", () => {
  let antes: string | undefined;
  beforeEach(() => {
    antes = process.env.PAINEL_LINK_TOKEN;
    process.env.PAINEL_LINK_TOKEN = TOKEN;
  });
  afterEach(() => {
    if (antes === undefined) delete process.env.PAINEL_LINK_TOKEN;
    else process.env.PAINEL_LINK_TOKEN = antes;
  });

  it("token certo: cookie __Host- com HttpOnly, Secure, SameSite=Lax e Path=/ (sem Domain)", async () => {
    const r = await abrir(TOKEN);
    expect(r.status).toBe(200);
    const cookie = r.headers.get("set-cookie") ?? "";
    const partes = cookie.split(";").map((p) => p.trim());
    expect(partes[0]).toMatch(/^__Host-painel=[A-Za-z0-9_-]+$/);
    expect(partes).toContain("HttpOnly");
    expect(partes).toContain("Secure");
    expect(partes).toContain("SameSite=Lax");
    expect(partes).toContain("Path=/");
    expect(cookie).not.toMatch(/SameSite=Strict/i);
    expect(cookie).not.toMatch(/Domain=/i);
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("página intermediária: refresh para /, botão grande e aviso do WhatsApp; nunca ecoa o token", async () => {
    const r = await abrir(TOKEN);
    const html = await r.text();
    expect(html).toContain('http-equiv="refresh" content="0;url=/"');
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*>Abrir o painel<\/a>/);
    expect(html).toMatch(/min-height:\s*(4[4-9]|[5-9]\d)px/);
    expect(html).toContain("abra este link no navegador do celular (Chrome/Safari), não dentro do WhatsApp");
    expect(html).not.toContain(TOKEN);
    expect(r.headers.get("set-cookie")).not.toContain(TOKEN);
  });

  it("token errado: 404 e nenhum cookie", async () => {
    const r = await abrir(TOKEN.slice(0, -1) + (TOKEN.endsWith("A") ? "B" : "A"));
    expect(r.status).toBe(404);
    expect(r.headers.get("set-cookie")).toBeNull();
  });
});
