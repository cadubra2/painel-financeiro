import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { mesPorExtenso } from "@/lib/caixa";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import {
  calcularAgora,
  dataDoItem,
  entradasDoPeriodo,
  lerFiltros,
  periodoDe,
  porSocio,
  porSocioMesAMes,
  restante,
  SEM_SOCIO,
  SOCIOS_PADRAO,
  sociosDa,
  temAtribuicao,
} from "@/lib/visao/contas";
import { janelaDoAReceber, naJanela, nomeDoPeriodo, periodoDaAba, tituloDaTela } from "@/lib/visao/periodo-da-tela";

type Bruto = Record<string, unknown> & { extrato: Record<string, unknown>[] };
const copia2 = () => structuredClone(exemplo2) as unknown as Bruto;

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

/** O exemplo 2.0 virado 2.1.0: cada entrada ganha `atribuicao` a partir do caso, como o coletor v10 faz. */
function exemplo21(): Bruto {
  const r = copia2();
  r.versao_do_contrato = "2.1.0";
  for (const t of r.extrato) {
    if (t.direcao !== "entrada") continue;
    const caso = t.caso as { advogado: string | null; captacao: string | null } | null;
    t.atribuicao = {
      advogado: caso?.advogado ?? null,
      quem_fechou: caso?.captacao ?? null,
      quem_fechou_de: caso?.captacao ? "captacao_da_planilha" : null,
    };
  }
  r.por_socio = { base: "extrato_entradas_na_soma", meses: [], socios: ["Marcos", "Diego", "Tiago"], pelo_advogado: [], por_quem_fechou: [], atribuicao: {} };
  return r;
}

describe("o mês por extenso", () => {
  it("diz o mês inteiro, com acento", () => {
    expect(mesPorExtenso("2026-10")).toBe("outubro de 2026");
    expect(mesPorExtenso("2026-03")).toBe("março de 2026");
    expect(mesPorExtenso("2027-01")).toBe("janeiro de 2027");
  });
});

describe("toda tela abre no mês atual (16/10)", () => {
  const v = visao(exemplo2);

  it("sem escolha (ou escolha inválida), Entradas/Saídas/Saúde e o Extrato ficam no mês corrente", () => {
    expect(v.hoje).toBe("2026-10-16");
    expect(periodoDaAba(v, undefined).chave).toBe("mes");
    expect(periodoDaAba(v, "tudo").chave).toBe("mes");
    expect(periodoDaAba(v, "xyz").periodo).toMatchObject({ de: "2026-10-01", ate: "2026-10-16" });
    expect(lerFiltros(v, {}).periodo).toBe("mes");
  });

  it("o título diz o mês por extenso; outros períodos dizem o rótulo", () => {
    expect(tituloDaTela("Entradas", v, periodoDe(v, "mes"))).toBe("Entradas de outubro de 2026");
    expect(tituloDaTela("Saídas", v, periodoDe(v, "mes-passado"))).toBe("Saídas de setembro de 2026");
    expect(tituloDaTela("Entradas", v, periodoDe(v, "3m"))).toBe("Entradas · 3 meses (ago/2026 a out/2026)");
    expect(tituloDaTela("Extrato", v, periodoDe(v, "hoje"))).toBe("Extrato · Hoje");
    // O link de um mês do "mês a mês" (datas livres, mês inteiro) também vira o mês por extenso.
    expect(nomeDoPeriodo(v, { de: "2025-11-01", ate: "2025-11-30", rotulo: "x" })).toBe("novembro de 2025");
    expect(nomeDoPeriodo(v, { de: "2025-11-01", ate: "2025-11-20", rotulo: "x" })).toBe("x");
  });
});

describe("A receber: o mês pelo vencimento", () => {
  const v = visao(exemplo2);

  it("as janelas: o mês inteiro (até o último dia), antes, depois e tudo", () => {
    expect(janelaDoAReceber(v, undefined)).toEqual({ chave: "mes", de: "2026-10-01", ate: "2026-10-31", nome: "outubro de 2026" });
    expect(janelaDoAReceber(v, "antes")).toMatchObject({ de: "0000-01-01", ate: "2026-09-30" });
    expect(janelaDoAReceber(v, "depois")).toMatchObject({ de: "2026-11-01", ate: "9999-12-31" });
    expect(janelaDoAReceber(v, "qualquer").chave).toBe("mes");
    const dezembro = { ...v, hoje: "2026-12-10" };
    expect(janelaDoAReceber(dezembro, "depois").de).toBe("2027-01-01");
    expect(janelaDoAReceber(dezembro, "mes").ate).toBe("2026-12-31");
  });

  it("sem data, o item só aparece em 'tudo em aberto'", () => {
    expect(naJanela(null, janelaDoAReceber(v, "mes"))).toBe(false);
    expect(naJanela(null, janelaDoAReceber(v, "tudo"))).toBe(true);
  });

  it("o item vale pelo vencimento; sem vencimento, pela referência", () => {
    const [registrado, deducao] = v.a_receber;
    expect(dataDoItem(registrado!)).toBe("2026-11-10");
    expect(dataDoItem(deducao!)).toBe("2026-10-01");
    const mes = janelaDoAReceber(v, "mes");
    expect(v.a_receber.filter((a) => naJanela(dataDoItem(a), mes)).map((a) => a.tipo_de_informacao)).toEqual(["deducao"]);
  });

  it("o Agora e a tela A receber somam o mesmo mês", () => {
    const a = calcularAgora(v);
    const mes = janelaDoAReceber(v, "mes");
    const doMes = v.a_receber.filter((x) => naJanela(dataDoItem(x), mes));
    const soma = (t: string) => doMes.filter((x) => x.tipo_de_informacao === t).reduce((s, x) => s + restante(x), 0);
    expect(a.a_receber_do_mes.registrado).toBe(soma("registrado"));
    expect(a.a_receber_do_mes.deducao).toBe(soma("deducao"));
    expect(a.a_receber_do_mes.deducao).toBe(150000);
  });
});

describe("contrato 2.1.0 — por sócio", () => {
  it("o 2.1.0 com atribuicao e por_socio passa; o 2.0 não tem atribuição", () => {
    const v = visao(exemplo21());
    expect(v.versao).toBe("2.1.0");
    expect(temAtribuicao(v)).toBe(true);
    expect(v.socios).toEqual(["Marcos", "Diego", "Tiago"]);
    expect(temAtribuicao(visao(exemplo2))).toBe(false);
    expect(visao(exemplo2).socios).toBeNull();
  });

  it("as duas contas lado a lado; cada coluna soma o total das entradas", () => {
    const v = visao(exemplo21());
    const entradas = entradasDoPeriodo(v, periodoDe(v, "mes"));
    const p = porSocio(entradas, sociosDa(v));
    const total = entradas.reduce((t, l) => t + l.valor_cents, 0);
    expect(p.total).toEqual({ cents: total, pagamentos: entradas.length });
    for (const conta of ["pelo_advogado", "por_quem_fechou"] as const) {
      expect(p.linhas.reduce((t, l) => t + l[conta].cents, 0)).toBe(total);
      expect(p.linhas.reduce((t, l) => t + l[conta].pagamentos, 0)).toBe(entradas.length);
    }
    const de = (nome: string) => p.linhas.find((l) => l.nome === nome);
    // Os três sócios e o "Sem sócio" aparecem sempre, mesmo zerados; Base de Clientes e Outros só com dinheiro.
    expect(p.linhas.filter((l) => l.grupo === "socio").map((l) => l.nome)).toEqual(["Marcos", "Diego", "Tiago"]);
    expect(de(SEM_SOCIO)).toBeDefined();
    // Outubro do exemplo: Diego é advogado de 2 × 1.500 e Tiago de 5.000; a Beatriz não é sócia (Outros).
    expect(de("Diego")!.pelo_advogado).toEqual({ cents: 300000, pagamentos: 2 });
    expect(de("Tiago")!.pelo_advogado).toEqual({ cents: 500000, pagamentos: 1 });
    expect(de("Outros (não sócio)")!.pelo_advogado).toEqual({ cents: 33257, pagamentos: 1 });
    expect(de("Marcos")!.pelo_advogado.cents).toBe(0);
    // Quem fechou: Tiago 2 × 1.500, Marcos 332,57, Base de Clientes 5.000.
    expect(de("Tiago")!.por_quem_fechou).toEqual({ cents: 300000, pagamentos: 2 });
    expect(de("Marcos")!.por_quem_fechou).toEqual({ cents: 33257, pagamentos: 1 });
    expect(de("Base de Clientes")!.por_quem_fechou).toEqual({ cents: 500000, pagamentos: 1 });
    expect(de("Diego")!.por_quem_fechou.cents).toBe(0);
    expect(p.atribuido.pelo_advogado).toBeCloseTo(800000 / total);
    expect(p.atribuido.por_quem_fechou).toBeCloseTo(333257 / total);
    expect(p.quem_fechou_de).toEqual({ captacao_da_planilha: 4 });
  });

  it("mês a mês: cada mês soma as entradas daquele mês", () => {
    const v = visao(exemplo21());
    const meses = porSocioMesAMes(v);
    expect(meses[0]!.mes).toBe("2026-10");
    const set = meses.find((m) => m.mes === "2026-09")!;
    expect(set.p.total.cents).toBe(entradasDoPeriodo(v, { de: "2026-09-01", ate: "2026-09-30" }).reduce((t, l) => t + l.valor_cents, 0));
  });

  it("por_socio torto ou null não derruba o retrato: valem os sócios de sempre", () => {
    const r = exemplo21();
    r.por_socio = { socios: "Marcos" };
    const v = visao(r);
    expect(v.socios).toBeNull();
    expect(sociosDa(v)).toEqual(SOCIOS_PADRAO);
    const n = exemplo21();
    n.por_socio = null;
    expect(sociosDa(visao(n))).toEqual(SOCIOS_PADRAO);
  });

  it("atribuição torta numa linha vira null (Sem sócio) sem recusar o retrato", () => {
    const r = exemplo21();
    const i = r.extrato.findIndex((t) => t.direcao === "entrada");
    r.extrato[i]!.atribuicao = { advogado: 42 };
    const v = visao(r);
    expect(v.extrato.find((l) => l.id === r.extrato[i]!.id)!.atribuicao).toBeNull();
  });

  it("saída nunca tem atribuição", () => {
    const r = exemplo21();
    const s = r.extrato.find((t) => t.direcao === "saida")!;
    s.atribuicao = { advogado: "Marcos", quem_fechou: "Marcos", quem_fechou_de: "captacao_da_planilha" };
    const v = visao(r);
    expect(v.extrato.filter((l) => l.direcao === "saida").every((l) => l.atribuicao === null)).toBe(true);
  });
});
