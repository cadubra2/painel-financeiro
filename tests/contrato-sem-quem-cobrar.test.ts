import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "@/proxy";
import exemplo from "@/exemplo/retrato.exemplo.json";
import { NOME_DO_COOKIE, valorDoCookie } from "@/lib/link";
import { CORPO_404 } from "@/lib/nao-encontrado";
import schema from "@/exemplo/retrato.schema.json";
import { analisar } from "@/lib/regras";
import { deRetrato } from "@/lib/regras/de-retrato";
import { validarRetrato } from "@/lib/retrato/validar";

// A aba "Quem cobrar" saiu do painel em 16/10/2026. O contrato NÃO muda: o coletor pode seguir mandando
// a_receber (com ou sem ficha) e o painel aceita o retrato do mesmo jeito.

type Bruto = Record<string, unknown> & { a_receber: (Record<string, unknown> & { ficha?: unknown })[] };
const copia = () => structuredClone(exemplo) as unknown as Bruto;

describe("contrato 1.6.0 sem a aba Quem cobrar", () => {
  it("o schema copiado segue o 1.6.0, com a ficha opcional", () => {
    expect(schema.properties.versao_do_contrato.enum).toContain("1.6.0");
    const recebivel = schema.$defs.recebivel as { required: string[]; properties: Record<string, unknown> };
    expect(recebivel.properties).toHaveProperty("ficha");
    expect(recebivel.required).not.toContain("ficha");
  });

  it("retrato com ficha, sem ficha, com ficha null ou ficha estranha: todos aceitos", () => {
    expect(exemplo.a_receber.some((a) => "ficha" in a)).toBe(true);
    expect(validarRetrato(exemplo).ok).toBe(true);

    const sem = copia();
    sem.versao_do_contrato = "1.5.0";
    for (const a of sem.a_receber) delete a.ficha;
    expect(validarRetrato(sem).ok).toBe(true);

    for (const ficha of [null, {}, "x", { campo_novo: 1 }]) {
      const r = copia();
      for (const a of r.a_receber) a.ficha = ficha;
      expect(validarRetrato(r).ok).toBe(true);
    }
  });

  it("retrato sem nenhum a_receber também é aceito e as regras rodam", () => {
    const r = copia();
    r.a_receber = [];
    const v = validarRetrato(r);
    expect(v.ok).toBe(true);
    if (v.ok && v.maior === 1) expect(() => analisar(deRetrato(v.retrato))).not.toThrow();
  });
});

describe("endereço antigo /cobrar", () => {
  const TOKEN = "t".repeat(40);
  afterEach(() => vi.unstubAllEnvs());
  const pedido = (cookie?: string) =>
    new NextRequest("https://painel.exemplo.invalid/cobrar", { headers: cookie ? { cookie: `${NOME_DO_COOKIE}=${cookie}` } : {} });

  it("com acesso, cai em A receber", () => {
    vi.stubEnv("PAINEL_LINK_TOKEN", TOKEN);
    const r = proxy(pedido(valorDoCookie(TOKEN)));
    expect(r.status).toBe(307);
    expect(new URL(r.headers.get("location")!).pathname).toBe("/a-receber");
  });

  it("sem acesso, o mesmo 404 de qualquer endereço", async () => {
    vi.stubEnv("PAINEL_LINK_TOKEN", TOKEN);
    const r = proxy(pedido());
    expect(r.status).toBe(404);
    expect(await r.text()).toBe(CORPO_404);
  });
});
