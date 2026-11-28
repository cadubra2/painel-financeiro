import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { lerMeta } from "@/lib/painel/meta";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { marcarDistribuicao } from "@/lib/visao/distribuicao";
import {
  deOndeVeioPorTipo,
  jaVendido,
  metaDoMes,
  recebimentosDoMes,
  ritmoContraMesPassado,
  serieDosMeses,
  ultimasMovimentacoes,
} from "@/lib/visao/painel-de-bordo";
import { DO_BANCO } from "@/lib/visao/regua-da-planilha";
import type { FonteDaLinha, LinhaDoExtrato, TipoDeEntrada } from "@/lib/visao/tipos";

/**
 * Painel de bordo (versão 2 da Agora, escolhida em 18/11/2026). As contas são as de sempre (totais(),
 * mesAMes()); aqui só se monta o que os gráficos e cartões novos desenham. Dados FALSOS.
 */

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

const base = visao(exemplo2);

let seq = 0;
function l(fonte: FonteDaLinha, data: string, valor_cents: number, direcao: "entrada" | "saida", x: Partial<LinhaDoExtrato> = {}): LinhaDoExtrato {
  const doBanco = DO_BANCO.has(fonte);
  seq++;
  return {
    id: `pb${seq}`,
    fonte,
    banco: "Mercado Pago",
    conta: doBanco ? "conta_corrente" : null,
    data,
    data_no_caixa: data,
    ocorrido_em: null,
    direcao,
    valor_cents,
    bruto_cents: null,
    taxa_cents: null,
    situacao: "lancada",
    natureza: "movimento",
    operacao: doBanco ? "pix" : null,
    descricao: "linha de teste",
    categoria: null,
    pessoa: null,
    caso: null,
    conferencia: { situacao: "nao_conferido", por: null, em: null, par: null, linha_da_planilha: null, par_ids: [], lancamento: null },
    na_soma: true,
    motivo_fora: null,
    possivel_dobra_com: [],
    agregada: false,
    atribuicao: null,
    grupo: null,
    ...x,
  };
}

const tipo = (t: TipoDeEntrada) => ({ plano: "Receita", conta: "x", tipo: null, operacional: null, tipo_de_entrada: t, de_onde: "planilha" });

function com(extrato: LinhaDoExtrato[], hoje = "2026-11-17", extra: Partial<Visao> = {}): Visao {
  return { ...base, hoje, parametros: { ...base.parametros, janela_de: "2025-11-01" }, extrato: marcarDistribuicao(extrato), ...extra };
}

describe("meta do mês (variável PAINEL_META_MENSAL, em reais)", () => {
  it("sem variável, vazia ou zero: sem meta", () => {
    expect(lerMeta(undefined, "2026-11")).toBeNull();
    expect(lerMeta("", "2026-11")).toBeNull();
    expect(lerMeta("  ", "2026-11")).toBeNull();
    expect(lerMeta("0", "2026-11")).toBeNull();
  });

  it("aceita o valor como uma pessoa escreveria", () => {
    expect(lerMeta("100000", "2026-11")).toBe(10_000_000);
    expect(lerMeta("100.000", "2026-11")).toBe(10_000_000);
    expect(lerMeta("100.000,00", "2026-11")).toBe(10_000_000);
    expect(lerMeta("R$ 100.000,50", "2026-11")).toBe(10_000_050);
    expect(lerMeta("85000,5", "2026-11")).toBe(8_500_050);
  });

  it("meta por mês, com padrão para os outros meses", () => {
    const x = "2026-11=100000; 2026-12=120.000; padrao=90000";
    expect(lerMeta(x, "2026-11")).toBe(10_000_000);
    expect(lerMeta(x, "2026-12")).toBe(12_000_000);
    expect(lerMeta(x, "2027-01")).toBe(9_000_000);
    expect(lerMeta("2026-11=100000", "2026-12")).toBeNull();
  });

  it("texto que não é número não vira meta (e não quebra a tela)", () => {
    expect(lerMeta("cem mil", "2026-11")).toBeNull();
    expect(lerMeta("-5000", "2026-11")).toBeNull();
    expect(lerMeta("2026-11=abc", "2026-11")).toBeNull();
  });
});

describe("série dos meses (Entrou × despesas, com a distribuição à parte)", () => {
  const v = com([
    l("mercado_pago", "2026-11-05", 4_882_180, "entrada"),
    l("pluggy_conta", "2026-11-06", 3_004_282, "saida"),
    l("pluggy_conta", "2026-11-09", 1_959_254, "saida", { distribuicao: "documento" }),
    l("mercado_pago", "2026-10-10", 10_360_000, "entrada"),
    l("pluggy_conta", "2026-10-11", 5_000_000, "saida"),
    l("pluggy_conta", "2026-10-12", 100_000, "saida", { na_soma: false, motivo_fora: "transferencia_cartao" }),
  ]);

  it("do mais velho ao mais novo, 13 meses; o atual é parcial", () => {
    const s = serieDosMeses(v);
    expect(s).toHaveLength(13);
    expect(s[0]!.mes).toBe("2025-11");
    expect(s.at(-1)!.mes).toBe("2026-11");
    expect(s.at(-1)!.parcial).toBe(true);
    expect(s.at(-2)!.parcial).toBe(false);
  });

  it("a distribuição aos sócios não entra nas despesas nem no resultado", () => {
    const nov = serieDosMeses(v).at(-1)!;
    expect(nov).toMatchObject({ entrou: 4_882_180, despesas: 3_004_282, distribuicao: 1_959_254, resultado: 4_882_180 - 3_004_282 });
    const out = serieDosMeses(v).at(-2)!;
    expect(out).toMatchObject({ entrou: 10_360_000, despesas: 5_000_000, distribuicao: 0 });
  });

  it("6 meses = os 6 mais novos", () => {
    expect(serieDosMeses(v, 6).map((m) => m.mes)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  });

  it("não inventa mês antes da janela do retrato", () => {
    const curta = com([], "2026-11-17", { parametros: { ...base.parametros, janela_de: "2026-09-01" } });
    expect(serieDosMeses(curta).map((m) => m.mes)).toEqual(["2026-09", "2026-10", "2026-11"]);
  });
});

describe("ritmo diário contra o mês passado", () => {
  it("entrou por dia neste mês (até hoje) contra o mês passado inteiro", () => {
    // nov: 17 dias, R$ 17.000 → R$ 1.000/dia; out: 31 dias, R$ 31.000 → R$ 1.000/dia × 1,25 = 38.750
    const v = com([l("mercado_pago", "2026-11-03", 1_700_000, "entrada"), l("mercado_pago", "2026-10-03", 3_875_000, "entrada")]);
    const r = ritmoContraMesPassado(v);
    expect(r.mes_passado).toBe("2026-10");
    expect(r.variacao).toBeCloseTo(1_000 / 1_250 - 1, 6); // −20%
  });

  it("sem entrada no mês passado: sem comparação", () => {
    expect(ritmoContraMesPassado(com([l("mercado_pago", "2026-11-03", 100, "entrada")])).variacao).toBeNull();
  });
});

describe("recebimentos do mês, dia a dia", () => {
  const v = com([
    l("mercado_pago", "2026-11-01", 100_000, "entrada"),
    l("mercado_pago", "2026-11-03", 200_000, "entrada"),
    l("mercado_pago", "2026-11-03", 50_000, "entrada", { na_soma: false, motivo_fora: "espelho_do_banco" }),
    l("pluggy_conta", "2026-11-04", 999_999, "saida"),
    l("mercado_pago", "2026-11-10", 300_000, "entrada"),
    l("mercado_pago", "2026-10-31", 777_777, "entrada"),
  ]);
  const r = recebimentosDoMes(v);

  it("um ponto por dia do mês; acumulado só até hoje", () => {
    expect(r.dias).toHaveLength(30);
    expect(r.dia_de_hoje).toBe(17);
    expect(r.dias[0]).toMatchObject({ dia: 1, entrou: 100_000, acumulado: 100_000 });
    expect(r.dias[2]).toMatchObject({ dia: 3, entrou: 200_000, acumulado: 300_000 });
    expect(r.dias[16]).toMatchObject({ dia: 17, acumulado: 600_000 });
    expect(r.dias[17]!.acumulado).toBeNull();
    expect(r.total).toBe(600_000);
  });

  it("no ritmo de hoje: total ÷ dias passados × dias do mês", () => {
    expect(r.projecao).toBe(Math.round((600_000 / 17) * 30));
  });

  it("nos 2 primeiros dias o ritmo ainda não diz nada", () => {
    expect(recebimentosDoMes(com([l("mercado_pago", "2026-11-01", 100, "entrada")], "2026-11-02")).projecao).toBeNull();
  });
});

describe("meta do mês: quanto falta e o ritmo do calendário", () => {
  const v = com([l("mercado_pago", "2026-11-05", 4_882_180, "entrada")]);

  it("sem meta: nada (o cartão some)", () => {
    expect(metaDoMes(v, null)).toBeNull();
  });

  it("como no desenho: 49% da meta, o calendário pedia 57%, falta R$ 51,2 mil em 13 dias", () => {
    const m = metaDoMes(v, 10_000_000)!;
    expect(m.feito).toBe(4_882_180);
    expect(m.parte).toBeCloseTo(0.4882, 3);
    expect(m.esperado).toBeCloseTo(17 / 30, 6);
    expect(m.falta).toBe(10_000_000 - 4_882_180);
    expect(m.dias_restantes).toBe(13);
    expect(m.por_dia).toBe(Math.ceil((10_000_000 - 4_882_180) / 13));
    expect(m.batida).toBe(false);
  });

  it("meta batida: falta zero", () => {
    const m = metaDoMes(v, 4_000_000)!;
    expect(m).toMatchObject({ batida: true, falta: 0, por_dia: 0 });
  });

  it("no último dia, o que falta é para hoje", () => {
    const m = metaDoMes(com([l("mercado_pago", "2026-11-05", 1_000, "entrada")], "2026-11-30"), 2_000)!;
    expect(m).toMatchObject({ dias_restantes: 0, por_dia: 1_000 });
  });
});

describe("já vendido, cai depois (o Mercado Pago ainda vai liberar)", () => {
  it("sem o saldo do Mercado Pago no retrato (antes do 2.4.0): não sabe", () => {
    const r = jaVendido(com([]));
    expect(r.a_liberar).toBeNull();
  });

  it("com o 2.4.0: o 'a liberar' medido na API, e os pagamentos pendentes do mês", () => {
    const v = com(
      [
        l("mercado_pago", "2026-11-16", 35_000, "entrada", { situacao: "pendente" }),
        l("mercado_pago", "2026-11-12", 20_000, "entrada", { situacao: "pendente" }),
        l("mercado_pago", "2026-10-12", 99_999, "entrada", { situacao: "pendente" }),
        l("mercado_pago", "2026-11-12", 10_000, "entrada"),
      ],
      "2026-11-17",
      { saldo_do_mercado_pago: { lido_em: "2026-11-17T15:00:00Z", falha_na_leitura: null, disponivel_cents: 1_000_000, a_liberar_cents: 590_000, total_cents: 1_590_000 } },
    );
    const r = jaVendido(v);
    expect(r.a_liberar).toBe(590_000);
    expect(r.lido_em).toBe("2026-11-17T15:00:00Z");
    expect(r.pendentes).toEqual({ linhas: 2, valor: 55_000 });
  });

  it("leitura que falhou: diz que falhou, sem número", () => {
    const v = com([], "2026-11-17", {
      saldo_do_mercado_pago: { lido_em: null, falha_na_leitura: "timeout", disponivel_cents: null, a_liberar_cents: null, total_cents: null },
    });
    expect(jaVendido(v)).toMatchObject({ a_liberar: null, falha: "timeout" });
  });
});

describe("de onde veio o dinheiro: por tipo", () => {
  it("o mês atual quando a maior parte já tem tipo", () => {
    const v = com([
      l("mercado_pago", "2026-11-03", 300_000, "entrada", { categoria: tipo("parcela") }),
      l("mercado_pago", "2026-11-04", 100_000, "entrada", { categoria: tipo("consulta") }),
      l("mercado_pago", "2026-11-05", 50_000, "entrada"),
    ]);
    const r = deOndeVeioPorTipo(v);
    expect(r.mes).toBe("2026-11");
    expect(r.trocou_de_mes).toBe(false);
    expect(r.grupos.map((g) => [g.nome, g.total])).toEqual([
      ["Parcela", 300_000],
      ["Consulta", 100_000],
      ["Sem tipo", 50_000],
    ]);
  });

  it("mês que a planilha ainda não lançou (menos da metade com tipo): usa o mês passado e avisa", () => {
    const v = com([
      l("mercado_pago", "2026-11-03", 300_000, "entrada"),
      l("mercado_pago", "2026-11-04", 100_000, "entrada", { categoria: tipo("consulta") }),
      l("mercado_pago", "2026-10-04", 800_000, "entrada", { categoria: tipo("exito") }),
    ]);
    const r = deOndeVeioPorTipo(v);
    expect(r.mes).toBe("2026-10");
    expect(r.trocou_de_mes).toBe(true);
    expect(r.grupos[0]).toMatchObject({ nome: "Êxito", total: 800_000 });
  });
});

describe("últimas movimentações", () => {
  it("só o banco (o dinheiro que passou), mais nova primeiro, com a distribuição; a planilha e o fora da soma ficam no Extrato", () => {
    const v = com([
      l("mercado_pago", "2026-11-16", 240_000, "entrada", { ocorrido_em: "2026-11-16T12:00:00Z" }),
      l("mercado_pago", "2026-11-17", 113_180, "entrada", { ocorrido_em: "2026-11-17T09:00:00Z" }),
      l("pluggy_conta", "2026-11-09", 1_959_254, "saida", { distribuicao: "documento" }),
      l("planilha_entradas", "2026-11-17", 5_000, "entrada", { conferencia: { situacao: "conferido", por: "planilha", em: null, par: null, linha_da_planilha: 9, par_ids: [], lancamento: null } }),
      l("pluggy_conta", "2026-11-17", 330_000, "saida", { na_soma: false, motivo_fora: "transferencia_cartao" }),
    ]);
    const u = ultimasMovimentacoes(v, 5);
    expect(u.map((x) => x.valor_cents)).toEqual([113_180, 240_000, 1_959_254]);
  });

  it("no modo só o grupo, as linhas do grupo", () => {
    const v = com([l("grupo_financeiro", "2026-11-17", 1_000, "entrada")], "2026-11-17", { modo: "grupo" });
    expect(ultimasMovimentacoes(v, 5)).toHaveLength(1);
  });
});
