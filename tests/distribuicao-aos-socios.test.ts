import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { calcularAgora, distribuicaoDoPeriodo, filtrarExtrato, lerFiltros, mesAMes, saidasDoPeriodo, totais } from "@/lib/visao/contas";
import { CATEGORIA_DE_DISTRIBUICAO, ehDistribuicao, marcarDistribuicao } from "@/lib/visao/distribuicao";
import { bancoXPlanilha } from "@/lib/visao/diferencas";
import { lancadoXNaoLancado } from "@/lib/visao/nao-lancado";
import { DO_BANCO } from "@/lib/visao/regua-da-planilha";
import type { FonteDaLinha, LinhaDoExtrato } from "@/lib/visao/tipos";

/**
 * "Distribuição aos sócios" à parte (18/11/2026): os 3 Pix de 09/11 da conta do Mercado Pago foram a
 * divisão de lucro entre os sócios. Não é despesa: sai do "Saiu" e do resultado do mês e aparece separada. Dados FALSOS.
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
    id: `d${seq}`,
    fonte,
    banco: "Mercado Pago",
    conta: fonte === "pluggy_cartao" ? "cartao_credito" : doBanco ? "conta_corrente" : null,
    data,
    data_no_caixa: data,
    ocorrido_em: null,
    direcao,
    valor_cents,
    bruto_cents: null,
    taxa_cents: null,
    situacao: doBanco ? "lancada" : "registrada",
    natureza: "movimento",
    operacao: doBanco ? "pix" : null,
    descricao: "linha de teste",
    categoria: null,
    pessoa: null,
    caso: null,
    conferencia: { situacao: doBanco ? "nao_conferido" : "conferido", por: null, em: null, par: null, linha_da_planilha: doBanco ? null : 2000 + seq, par_ids: [], lancamento: null },
    na_soma: true,
    motivo_fora: null,
    possivel_dobra_com: [],
    agregada: false,
    atribuicao: null,
    grupo: null,
    ...x,
  };
}

const cat = (conta: string, plano = "Despesas") => ({ plano, conta, tipo: null, operacional: null, tipo_de_entrada: null, de_onde: "planilha" });

/** Par banco × planilha: banco conferido, planilha espelho fora da soma. */
function par(banco: LinhaDoExtrato, planilha: LinhaDoExtrato): [LinhaDoExtrato, LinhaDoExtrato] {
  return [
    { ...banco, conferencia: { ...banco.conferencia, situacao: "conferido", por: "planilha", par: "casou", par_ids: [planilha.id] } },
    { ...planilha, na_soma: false, motivo_fora: "espelho_do_banco", conferencia: { ...planilha.conferencia, par: "casou", par_ids: [banco.id] } },
  ];
}

/** Novembro de 2026 parecido com o de verdade: entrou 48.821,80; despesas 30.042,82; 3 Pix aos sócios 46.339,38. */
function novembro(): Visao {
  const extrato = marcarDistribuicao([
    l("mercado_pago", "2026-11-05", 4_882_180, "entrada"),
    l("pluggy_conta", "2026-11-06", 3_004_282, "saida"),
    l("pluggy_conta", "2026-11-09", 1_959_254, "saida", { distribuicao: "documento" }),
    l("pluggy_conta", "2026-11-09", 1_346_362, "saida", { distribuicao: "documento" }),
    l("pluggy_conta", "2026-11-09", 1_328_322, "saida", { distribuicao: "nome" }),
    // outubro: uma distribuição antiga lançada na planilha (sem banco)
    l("planilha_saidas", "2026-10-20", 500_000, "saida", { categoria: cat("Distribuição de lucros", "Dividendos") }),
    l("planilha_saidas", "2026-10-21", 120_000, "saida", { categoria: cat("Aluguel") }),
  ]);
  return { ...base, hoje: "2026-11-18", parametros: { ...base.parametros, janela_de: "2025-11-01" }, extrato };
}

describe("o contrato: distribuicao_aos_socios na linha", () => {
  const comCampo = (valor: unknown) => {
    const r = structuredClone(exemplo2) as { versao_do_contrato: string; extrato: Record<string, unknown>[] };
    r.versao_do_contrato = "2.5.0";
    const i = r.extrato.findIndex((t) => t.direcao === "saida" && t.fonte === "pluggy_conta");
    expect(i).toBeGreaterThanOrEqual(0);
    r.extrato[i] = { ...r.extrato[i], distribuicao_aos_socios: valor };
    return { r, id: r.extrato[i]!.id as string };
  };

  it("o 2.5.0 é aceito e a linha chega marcada na Visão", () => {
    const { r, id } = comCampo("documento");
    const v = visao(r);
    const linha = v.extrato.find((x) => x.id === id);
    expect(linha?.distribuicao).toBe("documento");
  });

  it("valor desconhecido não recusa o retrato: a marca some", () => {
    const { r, id } = comCampo("palpite_novo");
    const v = visao(r);
    expect(v.extrato.find((x) => x.id === id)?.distribuicao ?? null).toBeNull();
  });

  it("sem o campo (coletor v16), nenhuma linha do exemplo vira distribuição", () => {
    expect(base.extrato.filter(ehDistribuicao)).toHaveLength(0);
  });
});

describe("a régua: o mesmo dos dois lados (banco e planilha)", () => {
  it("a categoria da planilha reconhece dividendos, distribuição e divisão de lucro, e não reconhece despesa comum", () => {
    for (const t of ["Dividendos", "Distribuição de lucros", "Distribuicao de Lucro", "Lucros distribuídos", "Divisão de lucro", "Distribuição aos sócios"]) {
      expect(CATEGORIA_DE_DISTRIBUICAO.test(t), t).toBe(true);
    }
    for (const t of ["Pró-labore", "Reembolso", "Aluguel", "Salário", "Retirada de caixa"]) expect(CATEGORIA_DE_DISTRIBUICAO.test(t), t).toBe(false);
  });

  it("linha da planilha com categoria de dividendos não some mais: vira distribuição", () => {
    const [x] = marcarDistribuicao([l("planilha_saidas", "2026-10-20", 500_000, "saida", { categoria: cat("Dividendos", "Dividendos") })]);
    expect(x!.distribuicao).toBe("categoria");
  });

  it("banco e planilha casados: os dois são distribuição, e o dinheiro conta uma vez só", () => {
    const [b, p] = par(l("pluggy_conta", "2026-11-09", 1_959_254, "saida"), l("planilha_saidas", "2026-11-09", 1_959_254, "saida", { categoria: cat("Distribuição de lucros") }));
    const ls = marcarDistribuicao([b, p]);
    expect(ls.map((y) => y.distribuicao)).toEqual(["categoria", "categoria"]);
    const t = totais(ls);
    expect(t.distribuicao).toBe(1_959_254);
    expect(t.saidas).toBe(0);
  });

  it("a categoria da planilha manda: recebedor sócio lançado como Reembolso é despesa", () => {
    const [b, p] = par(
      l("pluggy_conta", "2026-11-12", 35_000, "saida", { distribuicao: "documento" }),
      l("planilha_saidas", "2026-11-12", 35_000, "saida", { categoria: cat("Reembolso") }),
    );
    const ls = marcarDistribuicao([b, p]);
    expect(ls.map((y) => y.distribuicao ?? null)).toEqual([null, null]);
    expect(totais(ls).saidas).toBe(35_000);
  });

  it("planilha sem categoria casada com o banco do sócio herda a marca do banco", () => {
    const [b, p] = par(l("pluggy_conta", "2026-11-09", 1_328_322, "saida", { distribuicao: "nome" }), l("planilha_saidas", "2026-11-09", 1_328_322, "saida"));
    expect(marcarDistribuicao([b, p]).map((y) => y.distribuicao)).toEqual(["nome", "nome"]);
  });

  it("documento do sócio e categoria de distribuição juntos: fica 'documento' (a régua mais forte)", () => {
    const [b, p] = par(
      l("pluggy_conta", "2026-11-09", 1_346_362, "saida", { distribuicao: "documento" }),
      l("planilha_saidas", "2026-11-09", 1_346_362, "saida", { categoria: cat("Dividendos") }),
    );
    expect(marcarDistribuicao([b, p])[0]!.distribuicao).toBe("documento");
  });

  it("entrada nunca é distribuição (e a entrada de 'dividendos' segue fora do painel, como em 16/10)", () => {
    const [x] = marcarDistribuicao([l("mercado_pago", "2026-11-05", 10_000, "entrada", { distribuicao: "documento" })]);
    expect(x!.distribuicao ?? null).toBeNull();
  });
});

describe("as somas: o Saiu é só despesa", () => {
  const v = novembro();
  const a = calcularAgora(v);

  it("novembro: Saiu sem a distribuição, resultado = entradas − despesas, distribuição à parte", () => {
    expect(a.mes.entradas).toBe(4_882_180);
    expect(a.mes.saidas).toBe(3_004_282);
    expect(a.mes.resultado).toBe(4_882_180 - 3_004_282);
    expect(a.mes.distribuicao).toBe(1_959_254 + 1_346_362 + 1_328_322);
    expect(a.distribuicao_do_mes).toEqual({ linhas: 3, valor: 4_633_938 });
    // O caixa do mês depois da distribuição = o antigo "Faltou".
    expect(a.mes.resultado - a.mes.distribuicao).toBe(-2_756_040);
  });

  it("mês a mês: cada mês com a sua distribuição", () => {
    const m = mesAMes(v, 2);
    expect(m.map((x) => [x.mes, x.totais.saidas, x.totais.distribuicao])).toEqual([
      ["2026-11", 3_004_282, 4_633_938],
      ["2026-10", 120_000, 500_000],
    ]);
  });

  it("Saídas: a lista e o total não têm a distribuição; ela tem a sua", () => {
    const p = { de: "2026-11-01", ate: "2026-11-18" };
    expect(saidasDoPeriodo(v, p).reduce((t, x) => t + x.valor_cents, 0)).toBe(3_004_282);
    expect(distribuicaoDoPeriodo(v, p).map((x) => x.valor_cents)).toEqual([1_959_254, 1_346_362, 1_328_322]);
  });

  it("Extrato: filtro 'só a distribuição' e 'sem a distribuição'", () => {
    const so = filtrarExtrato(v, lerFiltros(v, { periodo: "mes", distribuicao: "so" }));
    const sem = filtrarExtrato(v, lerFiltros(v, { periodo: "mes", distribuicao: "sem", direcao: "saida" }));
    expect(so).toHaveLength(3);
    expect(totais(sem).saidas).toBe(3_004_282);
    expect(lerFiltros(v, { distribuicao: "qualquer" }).distribuicao).toBe("");
  });

  it("lançado × não lançado: as partes das saídas somam o Saiu novo (sem a distribuição)", () => {
    const n = lancadoXNaoLancado(v);
    expect(n.saidas.total.valor_cents).toBe(a.mes.saidas);
    expect(n.faltam.some((f) => f.valor_cents === 1_959_254)).toBe(false);
  });
});

/**
 * Diferenças (aba "Banco × planilha", 19/11/2026, opção A do maestro): o Pix de distribuição sem par na planilha não é o
 * "falta lançar" genérico. A aba 9. Dividendos é só fórmula (não registra pagamento): o lugar de lançar é a 5. Saídas,
 * com FCP - Distribuição de Lucros (a régua da v17 reconhece e o par casa).
 */
describe("Diferenças: o Pix de distribuição sem par tem motivo próprio", () => {
  const motivoDe = (b: ReturnType<typeof bancoXPlanilha>, m: string) => b.diferencas.find((d) => d.motivo === m);
  const idsDe = (b: ReturnType<typeof bancoXPlanilha>, m: string) => (motivoDe(b, m)?.linhas ?? []).map((x) => x.id);

  it("os 3 Pix de 09/11 saem do 'falta lançar' e vão para 'Distribuição aos sócios: lançar na 5. Saídas'", () => {
    const v = novembro();
    const b = bancoXPlanilha(v, "2026-11");
    const pix = v.extrato.filter((x) => DO_BANCO.has(x.fonte) && ehDistribuicao(x)).map((x) => x.id);
    expect(pix).toHaveLength(3);
    const d = motivoDe(b, "distribuicao_a_lancar")!;
    expect(d).toBeDefined();
    expect(d.titulo).toBe("Distribuição aos sócios: lançar na 5. Saídas como FCP - Distribuição de Lucros");
    expect(d.o_que_fazer).toContain("5. Saídas");
    expect(d.o_que_fazer).toContain("FCP - Distribuição de Lucros");
    expect(d.o_que_fazer).toContain("9. Dividendos");
    expect(d.pede_acao).toBe(true);
    expect(d.tom).toBe("atencao");
    expect(d.linhas.map((x) => x.id).sort()).toEqual([...pix].sort());
    expect(d.valor_cents).toBe(4_633_938);
    for (const m of ["falta_lancar", "depois_da_planilha"]) for (const id of pix) expect(idsDe(b, m)).not.toContain(id);
    // A conta continua fechando: o motivo novo explica o banco − planilha das saídas.
    expect(b.sem_explicacao).toEqual({ entradas: 0, saidas: 0 });
    expect(d.na_conta).toEqual({ entradas: 0, saidas: 4_633_938 });
  });

  it("vem logo depois dos motivos de lançamento, na ordem da tela", () => {
    const ms = bancoXPlanilha(novembro(), "2026-11").diferencas.map((d) => d.motivo);
    const i = ms.indexOf("distribuicao_a_lancar");
    expect(i).toBeGreaterThanOrEqual(0);
    for (const antes of ["falta_lancar", "depois_da_planilha"]) if (ms.includes(antes as never)) expect(ms.indexOf(antes as never)).toBeLessThan(i);
    for (const depois of ["so_na_planilha", "alfa_do_mes", "data_diferente"]) if (ms.includes(depois as never)) expect(ms.indexOf(depois as never)).toBeGreaterThan(i);
  });

  it("a saída comum sem par continua no 'falta lançar' / 'depois da planilha'", () => {
    const v = novembro();
    const b = bancoXPlanilha(v, "2026-11");
    const comum = v.extrato.find((x) => x.fonte === "pluggy_conta" && x.valor_cents === 3_004_282)!;
    expect([...idsDe(b, "falta_lancar"), ...idsDe(b, "depois_da_planilha")]).toContain(comum.id);
    expect(idsDe(b, "distribuicao_a_lancar")).not.toContain(comum.id);
  });

  it("lançado na 5. Saídas com FCP - Distribuição de Lucros: casa e não pede ação", () => {
    const [bx, px] = par(
      l("pluggy_conta", "2026-11-09", 1_959_254, "saida", { distribuicao: "documento" }),
      l("planilha_saidas", "2026-11-09", 1_959_254, "saida", { categoria: cat("FCP - Distribuição de Lucros", "FCP - Financiamentos Capital Próprio (Saídas)") }),
    );
    const extrato = marcarDistribuicao([bx, px]);
    expect(extrato.map((y) => y.distribuicao)).toEqual(["documento", "documento"]);
    const v: Visao = { ...base, hoje: "2026-11-18", parametros: { ...base.parametros, janela_de: "2025-11-01" }, extrato };
    const b = bancoXPlanilha(v, "2026-11");
    expect(motivoDe(b, "distribuicao_a_lancar")).toBeUndefined();
    expect(motivoDe(b, "falta_lancar")).toBeUndefined();
    expect(b.casou).toEqual({ linhas: 1, valor_cents: 1_959_254 });
  });

  it("com o mesmo valor na planilha em outra data (4 a 31 dias), vale a 'data diferente' (o lançamento existe)", () => {
    const bx = l("pluggy_conta", "2026-11-09", 1_346_362, "saida", { distribuicao: "documento" });
    const px = l("planilha_saidas", "2026-11-01", 1_346_362, "saida", { categoria: cat("FCP - Distribuição de Lucros", "FCP - Financiamentos Capital Próprio (Saídas)") });
    const v: Visao = { ...base, hoje: "2026-11-18", parametros: { ...base.parametros, janela_de: "2025-11-01" }, extrato: marcarDistribuicao([bx, px]) };
    const b = bancoXPlanilha(v, "2026-11");
    expect(idsDe(b, "data_diferente")).toContain(bx.id);
    expect(motivoDe(b, "distribuicao_a_lancar")).toBeUndefined();
  });
});
