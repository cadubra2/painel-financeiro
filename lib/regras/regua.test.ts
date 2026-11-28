import { describe, expect, it } from "vitest";
import { CUIDADO_PADRAO, comoAgir, etapaPorAtraso, type SituacaoDaCobranca } from "./regua";
import { ehDiaUtil } from "./datas";
import { FERIADOS_PADRAO } from "./parametros";
import { PROIBIDAS_NA_INSTRUCAO, umaFrase } from "./__teste__/frases";
import type { EtapaDaRegua } from "./tipos";

const HOJE = "2026-10-15"; // quinta

function sit(x: Partial<SituacaoDaCobranca> = {}): SituacaoDaCobranca {
  return {
    maior_atraso_dias: 5,
    total_em_aberto_centavos: 100_000,
    vencido_centavos: 100_000,
    esperado_centavos: 90_000,
    caso_em_andamento: false,
    ultimo_contato_cobranca: null,
    contatos_de_cobranca: null,
    promessa_de_pagamento: null,
    em_acordo: false,
    ...x,
  };
}

describe("etapaPorAtraso — a régua pelos dias", () => {
  const casos: [number, EtapaDaRegua | null][] = [
    [-4, null], [-3, "lembrete_antes"], [0, "lembrete_antes"],
    [1, "lembrete_1"], [3, "lembrete_1"], [4, "lembrete_2"], [10, "lembrete_2"],
    [11, "ligar"], [20, "ligar"], [21, "negociar"], [45, "negociar"],
    [46, "socio"], [90, "socio"], [91, "decidir_juridico"], [400, "decidir_juridico"],
  ];
  it.each(casos)("atraso %i → %s", (dias, etapa) => {
    expect(etapaPorAtraso(dias)).toBe(etapa);
  });
});

describe("comoAgir", () => {
  it("nada a fazer quando está longe de vencer ou zerado", () => {
    expect(comoAgir(sit({ maior_atraso_dias: -10, vencido_centavos: 0 }), HOJE)).toBeNull();
    expect(comoAgir(sit({ total_em_aberto_centavos: 0 }), HOJE)).toBeNull();
  });

  it("1º lembrete pelo WhatsApp, feito pelo financeiro, hoje (dia útil)", () => {
    const a = comoAgir(sit({ maior_atraso_dias: 2 }), HOJE)!;
    expect(a).toMatchObject({ etapa: "lembrete_1", quem: "financeiro", canal: "whatsapp", quando: HOJE, quando_texto: "hoje" });
    expect(a.frase).toContain("R$ 1.000,00");
  });

  it("lembrete antes: diz quando vence", () => {
    expect(comoAgir(sit({ maior_atraso_dias: 0, vencido_centavos: 0 }), HOJE)!.frase).toContain("vence hoje");
    expect(comoAgir(sit({ maior_atraso_dias: -1, vencido_centavos: 0 }), HOJE)!.frase).toContain("vence amanhã");
    expect(comoAgir(sit({ maior_atraso_dias: -3, vencido_centavos: 0 }), HOJE)!.frase).toContain("vence em 3 dias");
  });

  it("nunca sugere contato no fim de semana nem em feriado (19/10 = feriado local)", () => {
    const sabado = "2026-10-17";
    const a = comoAgir(sit({ maior_atraso_dias: 15 }), sabado)!;
    expect(a.quando).toBe("2026-10-20");
    expect(a.quando_texto).toBe("a partir de 20/10");
    expect(ehDiaUtil(a.quando, FERIADOS_PADRAO)).toBe(true);
  });

  it("respeita o intervalo mínimo de 3 dias desde o último contato de cobrança", () => {
    // contato 14/10 → pode de novo em 17/10 (sábado) → 19/10 feriado → 20/10
    const a = comoAgir(sit({ maior_atraso_dias: 15, ultimo_contato_cobranca: "2026-10-14" }), HOJE)!;
    expect(a.etapa).toBe("ligar");
    expect(a.quando).toBe("2026-10-20");
    // contato há uma semana: pode hoje
    expect(comoAgir(sit({ maior_atraso_dias: 15, ultimo_contato_cobranca: "2026-10-08" }), HOJE)!.quando).toBe(HOJE);
  });

  it("promessa futura: aguarda e liga no dia útil seguinte", () => {
    const a = comoAgir(sit({ maior_atraso_dias: 12, promessa_de_pagamento: "2026-10-20" }), HOJE)!;
    expect(a.etapa).toBe("aguardar_promessa");
    expect(a.quando).toBe("2026-10-21");
    expect(a.frase).toContain("20/10");
  });

  it("promessa quebrada sobe um degrau, no mínimo ligar", () => {
    expect(comoAgir(sit({ maior_atraso_dias: 2, promessa_de_pagamento: "2026-10-14" }), HOJE)!.etapa).toBe("ligar");
    expect(comoAgir(sit({ maior_atraso_dias: 15, promessa_de_pagamento: "2026-10-14" }), HOJE)!.etapa).toBe("negociar");
  });

  it("acordo em andamento: só acompanhar", () => {
    expect(comoAgir(sit({ maior_atraso_dias: 50, em_acordo: true }), HOJE)!.etapa).toBe("acompanhar_acordo");
  });

  it("dívida velha sem nenhum contato: o primeiro passo é ligar, não negociar", () => {
    expect(comoAgir(sit({ maior_atraso_dias: 60, contatos_de_cobranca: 0 }), HOJE)!.etapa).toBe("ligar");
    // contatos desconhecidos (null): segue a régua pelos dias
    expect(comoAgir(sit({ maior_atraso_dias: 60, contatos_de_cobranca: null }), HOJE)!.etapa).toBe("socio");
  });

  it("caso em andamento: da negociação em diante, quem conversa é o advogado do caso", () => {
    const a = comoAgir(sit({ maior_atraso_dias: 30, caso_em_andamento: true }), HOJE)!;
    expect(a.quem).toBe("advogado_do_caso");
    expect(a.frase.startsWith("Peça ao advogado do caso")).toBe(true);
    expect(comoAgir(sit({ maior_atraso_dias: 30 }), HOJE)!.quem).toBe("financeiro");
  });

  it("mais de 90 dias: decisão do SÓCIO, com o lembrete de renunciar ao mandato antes de ir à Justiça", () => {
    const a = comoAgir(sit({ maior_atraso_dias: 120 }), HOJE)!;
    expect(a).toMatchObject({ etapa: "decidir_juridico", quem: "socio" });
    expect(a.cuidado).toMatch(/renunciar antes ao mandato/);
  });

  it("parar: velho e pequeno, ou velho demais", () => {
    expect(comoAgir(sit({ maior_atraso_dias: 200, esperado_centavos: 5_000 }), HOJE)!.etapa).toBe("parar");
    expect(comoAgir(sit({ maior_atraso_dias: 200, esperado_centavos: 50_000 }), HOJE)!.etapa).toBe("decidir_juridico");
    expect(comoAgir(sit({ maior_atraso_dias: 800, esperado_centavos: 900_000 }), HOJE)!.etapa).toBe("parar");
  });

  it("toda ação: UMA frase, sem instrução constrangedora, com o cuidado de ética", () => {
    const situacoes: Partial<SituacaoDaCobranca>[] = [
      { maior_atraso_dias: -2, vencido_centavos: 0 }, { maior_atraso_dias: 2 }, { maior_atraso_dias: 7 },
      { maior_atraso_dias: 15 }, { maior_atraso_dias: 30 }, { maior_atraso_dias: 30, caso_em_andamento: true },
      { maior_atraso_dias: 60 }, { maior_atraso_dias: 60, caso_em_andamento: true }, { maior_atraso_dias: 120 },
      { maior_atraso_dias: 12, promessa_de_pagamento: "2026-10-20" }, { maior_atraso_dias: 50, em_acordo: true },
      { maior_atraso_dias: 50, em_acordo: true, caso_em_andamento: true },
      { maior_atraso_dias: 200, esperado_centavos: 1 },
    ];
    const etapas = new Set<string>();
    for (const x of situacoes) {
      const a = comoAgir(sit(x), HOJE)!;
      etapas.add(a.etapa);
      expect(umaFrase(a.frase), a.frase).toBe(true);
      for (const re of PROIBIDAS_NA_INSTRUCAO) expect(a.frase, `${a.etapa}: ${re}`).not.toMatch(re);
      expect(a.cuidado.length).toBeGreaterThan(20);
      expect(a.titulo.length).toBeGreaterThan(0);
    }
    expect(etapas.size).toBe(10); // todas as etapas exercitadas
    expect(CUIDADO_PADRAO).toMatch(/sem ameaça/);
  });

  it("é pura: mesma entrada, mesma saída", () => {
    const s = Object.freeze(sit({ maior_atraso_dias: 15, ultimo_contato_cobranca: "2026-10-14" }));
    expect(comoAgir(s, HOJE)).toEqual(comoAgir(s, HOJE));
  });
});
