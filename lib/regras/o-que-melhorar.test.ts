import { describe, expect, it } from "vitest";
import { analisar } from "./index";
import { oQueMelhorar, possiveisDobras } from "./o-que-melhorar";
import { entradaFalsa } from "./__teste__/entrada-falsa";
import { PROIBIDAS_NA_INSTRUCAO, umaFrase } from "./__teste__/frases";

const { indicadores, alertas } = oQueMelhorar(entradaFalsa());
const ind = (id: string) => indicadores.find((i) => i.id === id)!;
const alerta = (id: string) => alertas.find((a) => a.id === id);

describe("indicadores", () => {
  it("inadimplência = em aberto ÷ o que venceu nos últimos 90 dias", () => {
    // base 6.400,00; em aberto 4.400,00 → 68,75%
    expect(ind("inadimplencia")).toMatchObject({ valor: 68.8, valor_texto: "68,8%", situacao: "ruim" });
  });

  it("prazo médio de recebimento ponderado pelo valor (5 dias e 0 dia → 2,5)", () => {
    expect(ind("prazo_medio_recebimento")).toMatchObject({ valor: 2.5, situacao: "bom", valor_texto: "2,5 dias após vencer" });
  });

  it("valor vencido e a receber em 30 dias", () => {
    expect(ind("vencido_total").valor).toBe(500_000 + 300_000 + 80_000 + 60_000 + 15_000);
    expect(ind("a_receber_30_dias").valor).toBe(50_000 + 200_000);
  });

  it("ticket por área (90 dias), maior primeiro", () => {
    const t = ind("ticket_por_area");
    expect(t.valor).toBe(450_000);
    expect(t.detalhe).toEqual([
      { rotulo: "Trabalhista", valor: 500_000, valor_texto: "R$ 5.000,00", quantidade: 2 },
      { rotulo: "Previdenciário", valor: 400_000, valor_texto: "R$ 4.000,00", quantidade: 2 },
    ]);
  });

  it("rascunhos parados há mais de 3 dias (o de ontem não conta)", () => {
    expect(ind("rascunhos_parados")).toMatchObject({ valor: 2, valor_texto: "2 (R$ 523,45)" });
  });

  it("sem dados vira 'sem_dados', não zero", () => {
    const vazio = oQueMelhorar({ ...entradaFalsa(), recebiveis: [], contratos: [] });
    const i = (id: string) => vazio.indicadores.find((x) => x.id === id)!;
    expect(i("inadimplencia")).toMatchObject({ valor: null, situacao: "sem_dados" });
    expect(i("prazo_medio_recebimento")).toMatchObject({ valor: null, situacao: "sem_dados" });
    expect(i("ticket_por_area")).toMatchObject({ valor: null, situacao: "sem_dados" });
  });
});

describe("alertas", () => {
  it("despesa que subiu no último mês fechado (Marketing +150%) e a que já estourou no mês (Software)", () => {
    expect(alerta("despesa_subiu:Marketing:2026-09")).toMatchObject({ valor_centavos: 150_000 });
    expect(alerta("despesa_do_mes_passou:Software:2026-10")).toMatchObject({ valor_centavos: 70_000 });
    // subiu em %, mas é pouco dinheiro: não incomoda
    expect(alertas.some((a) => a.id.includes("Copa"))).toBe(false);
    expect(alertas.some((a) => a.id.includes("Aluguel"))).toBe(false);
  });

  it("dobras Mercado Pago × Pluggy: casamento um a um, descartado não conta", () => {
    const pares = possiveisDobras(entradaFalsa().movimentos).map(([a, b]) => `${a.id}+${b.id}`);
    expect(pares).toEqual(["mov-mp-1500+mov-pl-1500", "mov-mp-50a+mov-pl-50"]);
    expect(alerta("possiveis_dobras")).toMatchObject({ quantidade: 2, valor_centavos: 155_000 });
  });

  it("dobra que o Dados já marcou é respeitada", () => {
    const movs = [
      { id: "x1", data: "2026-10-01", tipo: "entrada" as const, valor_centavos: 100, fonte: "planilha" as const, estado: "confirmado" as const },
      { id: "x2", data: "2026-10-02", tipo: "entrada" as const, valor_centavos: 100, fonte: "pluggy" as const, estado: "confirmado" as const, possivel_dobra_de: "x1" },
    ];
    expect(possiveisDobras(movs).map(([a, b]) => [a.id, b.id])).toEqual([["x1", "x2"]]);
  });

  it("contrato assinado sem entrada (só quando sabemos que não entrou e já passou o prazo)", () => {
    expect(alerta("contrato_sem_entrada")).toMatchObject({ quantidade: 1, valor_centavos: 100_000, refs: ["ct-1"], gravidade: "critico" });
  });

  it("atraso longo vai ao sócio; dívida velha e pequena vira 'avaliar baixa'", () => {
    expect(alerta("atraso_longo")).toMatchObject({ refs: ["fabio"], valor_centavos: 500_000, gravidade: "critico" });
    expect(alerta("atraso_longo:parar")).toMatchObject({ refs: ["eva"], gravidade: "info" });
  });

  it("valor a receber sem vencimento e parcela da semana", () => {
    expect(alerta("recebivel_sem_vencimento")).toMatchObject({ refs: ["rec-h1"], valor_centavos: 70_000 });
    expect(alerta("vence_esta_semana")).toMatchObject({ refs: ["rec-c1"] });
  });

  it("saúde das fontes: planilha parada desde 08/10 e ZapSign nunca lido", () => {
    const planilha = alerta("fonte_parada:planilha")!;
    expect(planilha.titulo).toContain("08/10");
    expect(planilha.frase).toContain("Lance na planilha oficial os dias que faltam desde 08/10");
    expect(alerta("fonte_parada:zapsign")).toMatchObject({ gravidade: "critico" });
    expect(alerta("fonte_parada:pluggy")).toBeUndefined();
    expect(alerta("fonte_parada:mercado_pago")).toBeUndefined();
  });

  it("coletor parado: leitura velha vira alerta", () => {
    const e = entradaFalsa();
    e.fontes = [{ id: "pluggy", nome: "Pluggy", ultima_leitura: "2026-10-15T18:00:00-03:00", leitura_a_cada_horas: 0.1 }];
    expect(oQueMelhorar(e).alertas.find((a) => a.id === "fonte_parada:pluggy")!.titulo).toBe("Pluggy: sem leitura há 5 h");
  });

  it("inadimplência acima do limite gera alerta", () => {
    expect(alerta("inadimplencia")).toMatchObject({ gravidade: "critico" });
  });

  it("ordem: críticos primeiro, depois atenção, depois informação", () => {
    const g = alertas.map((a) => a.gravidade);
    const peso = { critico: 0, atencao: 1, info: 2 } as const;
    for (let i = 1; i < g.length; i++) expect(peso[g[i]!]).toBeGreaterThanOrEqual(peso[g[i - 1]!]);
  });

  it("todo alerta e indicador: UMA frase do que fazer, id único, sem instrução constrangedora", () => {
    expect(new Set(alertas.map((a) => a.id)).size).toBe(alertas.length);
    for (const x of [...alertas, ...indicadores]) {
      expect(umaFrase(x.frase), `${x.id}: ${x.frase}`).toBe(true);
      for (const re of PROIBIDAS_NA_INSTRUCAO) expect(x.frase, `${x.id}: ${re}`).not.toMatch(re);
    }
  });
});

describe("analisar (porta única)", () => {
  it("devolve hoje, fila e o que melhorar, de forma determinística", () => {
    const a = analisar(entradaFalsa());
    expect(a.hoje).toBe("2026-10-15");
    expect(a.quem_cobrar.length).toBe(6);
    expect(a).toEqual(analisar(entradaFalsa()));
    expect(JSON.parse(JSON.stringify(a))).toEqual(a); // serializável (vai para o cliente)
  });
});
