import { describe, expect, it } from "vitest";
import { chanceDeReceber, pontuacao, prioridadeDe, quemCobrar } from "./quem-cobrar";
import { entradaFalsa, HOJE } from "./__teste__/entrada-falsa";

describe("chanceDeReceber e pontuacao", () => {
  const base = { tem_contrato_assinado: false, ja_pagou_antes: false, promessa_ativa: false, em_acordo: false };

  it("cai com a idade da dívida", () => {
    const c = [0, 20, 50, 80, 150, 300, 500].map((d) => chanceDeReceber({ ...base, maior_atraso_dias: d }));
    for (let i = 1; i < c.length; i++) expect(c[i]!).toBeLessThan(c[i - 1]!);
  });

  it("contrato assinado, histórico de pagar, promessa e acordo pesam a favor; fica entre 0,05 e 0,97", () => {
    expect(chanceDeReceber({ ...base, maior_atraso_dias: 20 })).toBe(0.85);
    expect(chanceDeReceber({ ...base, maior_atraso_dias: 20, tem_contrato_assinado: true, ja_pagou_antes: true })).toBe(0.97);
    expect(chanceDeReceber({ ...base, maior_atraso_dias: 1000 })).toBe(0.05);
  });

  it("pontuação = valor × peso do atraso × chance (a vencer pesa 0,5; teto do peso em 90 dias)", () => {
    expect(pontuacao(100_000, 30, 1)).toBe(2_000); // R$ 1.000 × 2
    expect(pontuacao(100_000, -2, 1)).toBe(500);
    expect(pontuacao(100_000, 90, 1)).toBe(pontuacao(100_000, 300, 1));
    expect(prioridadeDe(2_000)).toBe("alta");
    expect(prioridadeDe(399)).toBe("baixa");
  });
});

describe("quemCobrar com a entrada falsa", () => {
  const fila = quemCobrar(entradaFalsa());
  const ids = fila.map((c) => c.cliente_id);

  it("usa o dia no fuso do escritório do gerado_em como hoje", () => {
    expect(quemCobrar(entradaFalsa(), { hoje: HOJE })).toEqual(fila);
  });

  it("ordena por valor × atraso × chance, e 'parar' vai para o fim", () => {
    expect(ids).toEqual(["fabio", "ana", "diego", "juca", "carla", "eva"]);
  });

  it("fica de fora: quitado, cancelado, sem vencimento e o que vence daqui a 20 dias", () => {
    for (const fora of ["gil", "iris", "hugo", "davi"]) expect(ids).not.toContain(fora);
  });

  it("junta as parcelas do mesmo cliente num cartão só", () => {
    const ana = fila.find((c) => c.cliente_id === "ana")!;
    expect(ana.itens.map((i) => i.recebivel_id)).toEqual(["rec-a1", "rec-a2"]);
    expect(ana).toMatchObject({
      total_em_aberto_centavos: 300_000, vencido_centavos: 300_000, a_vencer_centavos: 0,
      maior_atraso_dias: 25, chance_de_receber: 0.95, pontuacao: 5_225, prioridade: "alta",
    });
    expect(ana.acao.etapa).toBe("negociar");
  });

  it("cada cliente recebe a etapa certa da régua", () => {
    const etapa = Object.fromEntries(fila.map((c) => [c.cliente_id, c.acao.etapa]));
    expect(etapa).toEqual({
      fabio: "decidir_juridico", ana: "negociar", diego: "lembrete_1",
      juca: "aguardar_promessa", carla: "lembrete_antes", eva: "parar",
    });
    expect(fila.find((c) => c.cliente_id === "eva")!.prioridade).toBe("baixa");
  });

  it("não expõe dado pessoal além de nome e 4 últimos dígitos", () => {
    const permitidas = new Set([
      "cliente_id", "cliente_nome", "telefone_final", "total_em_aberto_centavos", "vencido_centavos",
      "a_vencer_centavos", "maior_atraso_dias", "itens", "chance_de_receber", "esperado_centavos",
      "pontuacao", "prioridade", "confianca", "responsavel", "link_no_hub", "acao",
    ]);
    for (const c of fila) {
      for (const k of Object.keys(c)) expect(permitidas.has(k), k).toBe(true);
      if (c.telefone_final) expect(c.telefone_final).toMatch(/^\d{4}$/);
    }
    expect(fila.find((c) => c.cliente_id === "diego")!.telefone_final).toBe("1234");
  });

  it("não altera a entrada", () => {
    const e = entradaFalsa();
    const copia = structuredClone(e);
    quemCobrar(e);
    expect(e).toEqual(copia);
  });
});

describe("dedução (provável/palpite) não entra na régua", () => {
  const base = entradaFalsa();
  const so = (recebiveis: typeof base.recebiveis) => quemCobrar({ ...base, recebiveis });
  const r = (id: string, x: Partial<(typeof base.recebiveis)[number]>) => ({
    id, cliente_id: "zeca", cliente_nome: "Zeca Dedução", origem: "contrato" as const,
    valor_centavos: 100_000, vencimento: "2026-09-01", ...x,
  });

  it("só dedução vencida → 'conferir', sem contato com o cliente", () => {
    const [c] = so([r("d1", { confianca: "provavel" })]);
    expect(c!.acao).toMatchObject({ etapa: "conferir", canal: "nenhum" });
    expect(c!.confianca).toBe("provavel");
  });

  it("dívida registrada vencida + dedução → a régua segue a registrada", () => {
    const [c] = so([r("d1", { confianca: "palpite", vencimento: "2026-08-01" }), r("c1", { vencimento: "2026-10-13" })]);
    expect(c!.acao.etapa).toBe("lembrete_1");
    expect(c!.acao.frase).toContain("R$ 1.000,00");
  });

  it("palpite pesa menos que registrado na pontuação", () => {
    const [certo] = so([r("c1", {})]);
    const [palpite] = so([r("p1", { confianca: "palpite" })]);
    expect(palpite!.pontuacao).toBeLessThan(certo!.pontuacao);
    expect(palpite!.prioridade).not.toBe("alta");
  });
});
