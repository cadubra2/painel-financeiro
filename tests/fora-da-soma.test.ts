import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { coberturaDoExtrato } from "@/lib/visao/cobertura";
import { calcularAgora } from "@/lib/visao/contas";

/**
 * Painel × faturamento (18/11/2026). O hub foi esvaziado em lote (03/11 e 17/11) e o coletor v15 tirou da soma TODA
 * linha do banco com o lançamento descartado: a Saúde mostrou "Mercado Pago 88 linhas · 0 na soma" sem dizer por quê,
 * e o Agora mostrou o mês só com a planilha sem avisar. O conserto da soma é no coletor (v16); aqui o painel passa a
 * DIZER o motivo de cada linha fora da soma e a avisar quando o hub tirou dinheiro do banco do mês.
 * Tudo aqui é FALSO (exemplo/retrato.exemplo-2.0.json, hoje = 16/10/2026).
 */

type Linha = Record<string, unknown> & { id: string; fonte: string; direcao: string; data_no_caixa: string; valor_cents: number; soma: { na_soma: boolean; motivo_fora: string | null }; conferencia: Record<string, unknown> };
type Bruto = Record<string, unknown> & { extrato: Linha[] };

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

/** O exemplo com as entradas do Mercado Pago de outubro descartadas no hub (o que a v15 mandou depois do lote). */
function comDescarteNoHub(): { bruto: Bruto; ids: string[]; cents: number } {
  const bruto = structuredClone(exemplo2) as unknown as Bruto;
  const alvo = bruto.extrato.filter((l) => l.fonte === "mercado_pago" && l.direcao === "entrada" && l.soma.na_soma && l.data_no_caixa.startsWith("2026-10"));
  for (const l of alvo) {
    l.soma = { na_soma: false, motivo_fora: "descartado_na_conferencia" };
    l.conferencia = { ...l.conferencia, situacao: "descartado", par: "nao_se_aplica", par_ids: [] };
  }
  return { bruto, ids: alvo.map((l) => l.id), cents: alvo.reduce((t, l) => t + l.valor_cents, 0) };
}

const MES = { de: "2026-10-01", ate: "2026-10-16", rotulo: "outubro" };

describe("Saúde › o que o extrato tem de cada fonte: o motivo de cada linha fora da soma", () => {
  it("conta as linhas fora da soma por motivo, só no período", () => {
    const { bruto, ids } = comDescarteNoHub();
    expect(ids.length).toBeGreaterThan(0);
    const mp = coberturaDoExtrato(visao(bruto), MES).find((c) => c.fonte === "mercado_pago")!;
    expect(mp.na_soma).toBe(0);
    expect(mp.fora_por_motivo.descartado_na_conferencia).toBe(ids.length);
    expect(mp.linhas).toBe(mp.na_soma + Object.values(mp.fora_por_motivo).reduce((t, n) => t + n, 0));
  });

  it("o retrato normal: o Pluggy repetido aparece com o seu motivo, e quem está toda na soma não tem motivo", () => {
    const c = coberturaDoExtrato(visao(exemplo2), MES);
    const pluggy = c.find((x) => x.fonte === "pluggy_conta")!;
    expect(pluggy.fora_por_motivo.entrada_pluggy_depois_do_corte).toBe(1);
    const cartao = c.find((x) => x.fonte === "pluggy_cartao")!;
    expect(cartao.fora_por_motivo).toEqual({ transferencia_cartao: 1 });
  });
});

describe("Agora: o hub tirou dinheiro do banco da soma do mês", () => {
  it("soma as linhas do BANCO do mês fora da soma por descarte na conferência", () => {
    const { bruto, ids, cents } = comDescarteNoHub();
    const a = calcularAgora(visao(bruto));
    expect(a.descartadas_do_mes).toEqual({ linhas: ids.length, valor: cents, entradas: cents, saidas: 0 });
  });

  it("sem descarte, zero (o aviso não aparece)", () => {
    expect(calcularAgora(visao(exemplo2)).descartadas_do_mes).toEqual({ linhas: 0, valor: 0, entradas: 0, saidas: 0 });
  });
});
