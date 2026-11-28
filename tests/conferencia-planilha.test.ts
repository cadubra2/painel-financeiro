import { describe, expect, it } from "vitest";
import exemplo1 from "@/exemplo/retrato.exemplo.json";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { casarComPlanilha, type LinhaDaPlanilha, type TransacaoDoBanco } from "@/lib/visao/casar-com-planilha";
import { calcularAgora } from "@/lib/visao/contas";

/** Régua da conciliação (16/10/2026): banco conferido = linha da planilha com mesmo valor, mesma direção, ±3 dias, 1-para-1. */

const t = (id: string, dia: string, valor = 10000, direcao: "entrada" | "saida" = "entrada", caixa = dia): TransacaoDoBanco => ({
  id,
  direcao,
  valor_cents: valor,
  datas: [dia, caixa],
});
const p = (id: string, dia: string, valor = 10000, direcao: "entrada" | "saida" = "entrada"): LinhaDaPlanilha => ({
  id,
  linha: Number(id.replace(/\D/g, "")) || null,
  direcao,
  valor_cents: valor,
  data: dia,
});
const pares = (m: Map<string, LinhaDaPlanilha>) => Object.fromEntries([...m].map(([k, v]) => [k, v.id]));

describe("casarComPlanilha — a régua", () => {
  it("mesmo valor, mesma direção, mesmo dia: casa", () => {
    expect(pares(casarComPlanilha([t("a", "2026-10-05")], [p("l1", "2026-10-05")]))).toEqual({ a: "l1" });
  });

  it("±3 dias é o limite: 3 dias antes ou depois casa, 4 não", () => {
    expect(pares(casarComPlanilha([t("a", "2026-10-05")], [p("l1", "2026-10-08")]))).toEqual({ a: "l1" });
    expect(pares(casarComPlanilha([t("a", "2026-10-05")], [p("l1", "2026-10-02")]))).toEqual({ a: "l1" });
    expect(pares(casarComPlanilha([t("a", "2026-10-05")], [p("l1", "2026-10-09")]))).toEqual({});
    expect(pares(casarComPlanilha([t("a", "2026-10-05")], [p("l1", "2026-10-01")]))).toEqual({});
    // Virada de mês conta dia corrido.
    expect(pares(casarComPlanilha([t("a", "2026-09-29")], [p("l1", "2026-10-02")]))).toEqual({ a: "l1" });
  });

  it("até R$ 0,05 de diferença ainda casa (arredondamento); 6 centavos ou direção diferente não", () => {
    expect(pares(casarComPlanilha([t("a", "2026-10-05", 10000)], [p("l1", "2026-10-05", 10001)]))).toEqual({ a: "l1" });
    expect(pares(casarComPlanilha([t("a", "2026-10-05", 10000)], [p("l1", "2026-10-05", 9995)]))).toEqual({ a: "l1" });
    expect(pares(casarComPlanilha([t("a", "2026-10-05", 10000)], [p("l1", "2026-10-05", 10006)]))).toEqual({});
    expect(pares(casarComPlanilha([t("a", "2026-10-05", 10000, "saida")], [p("l1", "2026-10-05", 10000, "entrada")]))).toEqual({});
  });

  it("o valor exato ganha do arredondamento, mesmo um dia mais longe", () => {
    const m = casarComPlanilha([t("a", "2026-10-05", 10000)], [p("l1", "2026-10-05", 10001), p("l2", "2026-10-06", 10000)]);
    expect(pares(m)).toEqual({ a: "l2" });
  });

  it("compra no cartão casa com a linha no vencimento da fatura, de 0 a 40 dias depois (e não antes)", () => {
    const compra = (dia: string) => ({ ...t("c", dia, 2122, "saida"), cartao: true });
    expect(pares(casarComPlanilha([compra("2026-10-02")], [p("l1", "2026-10-07", 2123, "saida")]))).toEqual({ c: "l1" });
    expect(pares(casarComPlanilha([compra("2026-09-23")], [p("l1", "2026-10-07", 2122, "saida")]))).toEqual({ c: "l1" });
    expect(pares(casarComPlanilha([compra("2026-08-20")], [p("l1", "2026-10-07", 2122, "saida")]))).toEqual({});
    expect(pares(casarComPlanilha([compra("2026-10-12")], [p("l1", "2026-10-07", 2122, "saida")]))).toEqual({});
    // Sem ser cartão, 5 dias é longe demais.
    expect(pares(casarComPlanilha([t("c", "2026-10-02", 2122, "saida")], [p("l1", "2026-10-07", 2122, "saida")]))).toEqual({});
  });

  it("valor igual em dias diferentes: cada transação fica com a linha do seu dia", () => {
    const m = casarComPlanilha(
      [t("dia01", "2026-10-01"), t("dia20", "2026-10-20")],
      [p("l19", "2026-10-19"), p("l02", "2026-10-02")],
    );
    expect(pares(m)).toEqual({ dia01: "l02", dia20: "l19" });
  });

  it("empate: duas transações disputam uma linha, fica a de data mais próxima", () => {
    const m = casarComPlanilha([t("dia10", "2026-10-10"), t("dia13", "2026-10-13")], [p("l12", "2026-10-12")]);
    expect(pares(m)).toEqual({ dia13: "l12" });
  });

  it("empate: uma transação com duas linhas possíveis fica com a mais próxima e deixa a outra livre", () => {
    const m = casarComPlanilha([t("a", "2026-10-10"), t("b", "2026-10-06")], [p("l08", "2026-10-08"), p("l11", "2026-10-11")]);
    expect(pares(m)).toEqual({ a: "l11", b: "l08" });
  });

  it("empate de distância exata: sempre o mesmo resultado (a transação mais antiga primeiro)", () => {
    const tx = [t("dia12", "2026-10-12"), t("dia10", "2026-10-10")];
    const linhas = [p("l11", "2026-10-11")];
    expect(pares(casarComPlanilha(tx, linhas))).toEqual({ dia10: "l11" });
    expect(pares(casarComPlanilha([...tx].reverse(), linhas))).toEqual({ dia10: "l11" });
  });

  it("1-para-1: uma linha da planilha não confere duas transações iguais", () => {
    const iguais = [t("a", "2026-10-05"), t("b", "2026-10-05")];
    expect(casarComPlanilha(iguais, [p("l1", "2026-10-05")]).size).toBe(1);
    const duas = casarComPlanilha(iguais, [p("l1", "2026-10-05"), p("l2", "2026-10-06")]);
    expect(duas.size).toBe(2);
    expect(new Set([...duas.values()].map((l) => l.id))).toEqual(new Set(["l1", "l2"]));
  });

  it("venda no cartão: vale o dia em que caiu no caixa quando é o mais perto", () => {
    expect(pares(casarComPlanilha([t("a", "2026-09-20", 10000, "entrada", "2026-10-14")], [p("l1", "2026-10-15")]))).toEqual({ a: "l1" });
  });
});

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}
const linha = (v: Visao, id: string) => {
  const l = v.extrato.find((x) => x.id === id);
  if (!l) throw new Error(`sem ${id}`);
  return l;
};

describe("caminho 1.x: a Júlia confere na planilha", () => {
  type Bruto1 = typeof exemplo1 & { planilha: { saidas: Record<string, unknown>[]; entradas: Record<string, unknown>[] } };
  const copia1 = () => structuredClone(exemplo1) as unknown as Bruto1;
  const saida = (id: string, linha: number, pagamento: string, valor_cents: number) => ({
    ...structuredClone(exemplo1.planilha.saidas[0]),
    id,
    linha,
    vencimento: pagamento,
    pagamento,
    valor_cents,
  });

  it("no exemplo FALSO nenhum movimento tem par: 4 linhas (R$ 2.159,90) fora da planilha e 1 liberação aguardando a linha ALFA", () => {
    const v = visao(copia1());
    expect(calcularAgora(v).nao_conferidas_do_mes).toEqual({ linhas: 4, valor: 215990 });
    // Venda no cartão de 20/09 que caiu no caixa em 14/10: é dinheiro liberado depois, vai para a linha ALFA de 31/10.
    expect(linha(v, "mv_EXEMPLO0002").conferencia).toMatchObject({ situacao: "aguardando", regua: "alfa_do_mes" });
    expect(calcularAgora(v).aguardando_do_mes).toEqual({ linhas: 1, valor: 33257 });
  });

  it("movimento com linha igual na planilha fica conferido pela planilha, com a linha guardada, e cada lado aponta o outro", () => {
    const r = copia1();
    r.planilha.saidas.push(saida("pl_TESTE0001", 1300, "2026-10-04", 21000));
    const v = visao(r);
    const mv = linha(v, "mv_EXEMPLO0005");
    expect(mv.conferencia).toMatchObject({ situacao: "conferido", por: "planilha", linha_da_planilha: 1300, par: "casou", par_ids: ["pl_TESTE0001"] });
    expect(linha(v, "pl_TESTE0001").conferencia).toMatchObject({ situacao: "conferido", par_ids: ["mv_EXEMPLO0005"] });
    expect(calcularAgora(v).nao_conferidas_do_mes).toEqual({ linhas: 3, valor: 215990 - 21000 });
  });

  it("lançamento confirmado no hub continua contando como conferido", () => {
    const r = copia1();
    r.movimentos[0]!.lancamento!.status = "confirmado";
    const v = visao(r);
    expect(linha(v, "mv_EXEMPLO0001").conferencia).toMatchObject({ situacao: "conferido", por: "hub" });
    expect(calcularAgora(v).nao_conferidas_do_mes).toEqual({ linhas: 3, valor: 215990 - 35000 });
  });

  it("o movimento descartado não gasta a linha da planilha", () => {
    const r = copia1();
    r.planilha.entradas.push({ ...structuredClone(exemplo1.planilha.entradas[0]), id: "pl_TESTE0002", linha: 1510, recebimento: "2026-10-06" });
    const v = visao(r);
    expect(linha(v, "mv_EXEMPLO0004").conferencia.situacao).toBe("descartado");
    expect(linha(v, "mv_EXEMPLO0003").conferencia).toMatchObject({ situacao: "conferido", linha_da_planilha: 1510 });
  });

  it("linha da planilha sem pagamento (só vencimento) não confere nada", () => {
    const r = copia1();
    r.planilha.saidas.push({ ...saida("pl_TESTE0003", 1301, "2026-10-02", 21000), pagamento: null });
    expect(linha(visao(r), "mv_EXEMPLO0005").conferencia.situacao).toBe("nao_conferido");
  });
});

describe("caminho 2.0: o painel completa a conferência do coletor, nunca rebaixa", () => {
  type Transacao = Record<string, unknown> & { id: string; conferencia: Record<string, unknown> };
  const copia2 = () => structuredClone(exemplo2) as unknown as { extrato: Transacao[] };
  const semSituacao = (r: { extrato: Transacao[] }) => {
    for (const x of r.extrato) delete x.conferencia.situacao;
    return r;
  };

  it("o coletor diz não conferido, mas mandou o par na planilha: o painel sobe para conferido", () => {
    const r = copia2();
    // O coletor v10 só marca conferido com valor exato; o par mais largo (cartão, bruto) vem em par_ids.
    r.extrato.find((x) => x.id === "mv_FALSO00000000013")!.conferencia.situacao = "nao_conferido";
    const v = visao(r);
    expect(linha(v, "mv_FALSO00000000013").conferencia).toMatchObject({ situacao: "conferido", por: "planilha", linha_da_planilha: 1494 });
  });

  it("o conferido do coletor e o descartado ficam como estão", () => {
    const v = visao(copia2());
    expect(linha(v, "mv_FALSO00000000007").conferencia.situacao).toBe("conferido");
    expect(linha(v, "mv_FALSO00000000027").conferencia.situacao).toBe("descartado");
  });

  it("sem situação: vale o par que o coletor mandou (inclusive compra casada com duas parcelas) e a conta não muda", () => {
    const v = visao(semSituacao(copia2()));
    // As 2 de R$ 1.500 de antes e as 3 linhas do exemplo sem par na planilha (R$ 312,40, R$ 350,00 e R$ 800,00).
    expect(calcularAgora(v).nao_conferidas_do_mes).toEqual({ linhas: 5, valor: 300000 + 146240 });
    expect(linha(v, "mv_FALSO00000000013").conferencia).toMatchObject({ situacao: "conferido", por: "planilha", linha_da_planilha: 1494 });
    expect(linha(v, "mv_FALSO00000000014").conferencia).toMatchObject({ situacao: "conferido", linha_da_planilha: 1301 });
    // A outra entrada de R$ 1.500 do dia 05 não pega a linha 1494 de novo.
    expect(linha(v, "mv_FALSO00000000012").conferencia).toMatchObject({ situacao: "nao_conferido", por: null });
    expect(linha(v, "mv_FALSO00000000027").conferencia.situacao).toBe("descartado");
  });

  it("sem situação e sem par: a régua acha a linha livre da planilha", () => {
    const r = semSituacao(copia2());
    const modelo = r.extrato.find((x) => x.id === "pe_FALSO00000000029")!;
    r.extrato.push({
      ...structuredClone(modelo),
      id: "pe_TESTE00000000099",
      data: "2026-10-14",
      data_no_caixa: "2026-10-14",
      conferencia: { ...structuredClone(modelo.conferencia), linha_da_planilha: 1530, par_ids: [] },
    });
    const v = visao(r);
    expect(linha(v, "mv_FALSO00000000009").conferencia).toMatchObject({
      situacao: "conferido",
      por: "planilha",
      linha_da_planilha: 1530,
      par: "casou",
    });
    expect(linha(v, "pe_TESTE00000000099").conferencia.par_ids).toEqual(["mv_FALSO00000000009"]);
    expect(calcularAgora(v).nao_conferidas_do_mes).toEqual({ linhas: 4, valor: 150000 + 146240 });
  });
});
