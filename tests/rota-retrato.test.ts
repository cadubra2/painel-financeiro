import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import exemplo1 from "@/exemplo/retrato.exemplo.json";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import exemploGrupo from "@/exemplo/retrato.exemplo-2.3-grupo.json";
import { assinar } from "@/lib/retrato/assinatura";
import type { RetratoGuardado } from "@/lib/retrato/guarda";

// A guarda de verdade fala com o Vercel Blob; aqui ela é um Map, uma chave por versão maior (como o Blob).
const guardados = new Map<number, RetratoGuardado>();
vi.mock("@/lib/retrato/guarda", () => ({
  lerGuardadoDa: async (maior: number) => guardados.get(maior) ?? null,
  guardar: async (maior: number, g: RetratoGuardado) => void guardados.set(maior, g),
}));

const { POST } = await import("@/app/api/retrato/route");

const SEGREDO = "s".repeat(64);

function pedido(corpoJson: unknown): Request {
  const corpo = gzipSync(Buffer.from(JSON.stringify(corpoJson)));
  const carimbo = String(Math.floor(Date.now() / 1000));
  return new Request("https://painel.exemplo.invalid/api/retrato", {
    method: "POST",
    headers: { "x-retrato-carimbo": carimbo, "x-retrato-assinatura": `sha256=${assinar(SEGREDO, carimbo, corpo)}` },
    body: corpo,
  });
}

describe("POST /api/retrato — 1.x e 2.x na virada do coletor", () => {
  beforeEach(() => {
    guardados.clear();
    vi.stubEnv("PAINEL_HMAC_SEGREDO", SEGREDO);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("aceita o 2.0 e guarda na chave do 2", async () => {
    const r = await POST(pedido(exemplo2));
    expect(r.status).toBe(200);
    expect((await r.json()).versao).toBe("2.0.0");
    expect(guardados.get(2)?.gerado_em).toBe(exemplo2.gerado_em);
    expect(guardados.has(1)).toBe(false);
  });

  it("o 1.x continua aceito e não apaga o 2.0 guardado (chaves separadas)", async () => {
    expect((await POST(pedido(exemplo2))).status).toBe(200);
    // O 1.x de exemplo é MAIS VELHO que o 2.0 guardado, mas vai para outra chave: não é 409.
    expect((await POST(pedido(exemplo1))).status).toBe(200);
    expect(guardados.get(1)?.gerado_em).toBe(exemplo1.gerado_em);
    expect(guardados.get(2)?.gerado_em).toBe(exemplo2.gerado_em);
  });

  it("reenvio do mesmo 2.0 (ou mais velho) é 409 e não sobrescreve", async () => {
    expect((await POST(pedido(exemplo2))).status).toBe(200);
    const antes = guardados.get(2);
    expect((await POST(pedido(exemplo2))).status).toBe(409);
    expect(guardados.get(2)).toBe(antes);
  });

  it("aceita o 2.3.0 do modo 'só o grupo' (fonte grupo_financeiro) e o completo mais novo volta a valer", async () => {
    const r = await POST(pedido(exemploGrupo));
    expect(r.status).toBe(200);
    expect((await r.json()).versao).toBe("2.3.0");
    expect(guardados.get(2)?.gerado_em).toBe(exemploGrupo.gerado_em);
    // A chave volta para o completo: o coletor manda o 2.2 na rodada seguinte, mais novo, e ele vale.
    const depois = { ...exemplo2, versao_do_contrato: "2.2.0", gerado_em: "2026-10-16T20:05:00Z" };
    expect((await POST(pedido(depois))).status).toBe(200);
    expect(guardados.get(2)?.gerado_em).toBe(depois.gerado_em);
  });

  it("versão maior desconhecida e forma errada: 422, sem guardar", async () => {
    expect((await POST(pedido({ ...exemplo2, versao_do_contrato: "3.0.0" }))).status).toBe(422);
    expect((await POST(pedido({ ...exemplo2, extrato: [{ id: "x" }] }))).status).toBe(422);
    expect(guardados.size).toBe(0);
  });

  it("sem assinatura certa: 401", async () => {
    const r = pedido(exemplo2);
    const ruim = new Request(r.url, { method: "POST", headers: { "x-retrato-carimbo": "1", "x-retrato-assinatura": "sha256=00" }, body: await r.arrayBuffer() });
    expect((await POST(ruim)).status).toBe(401);
  });
});
