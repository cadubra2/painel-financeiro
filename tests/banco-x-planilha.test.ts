import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { calcularAgora } from "@/lib/visao/contas";
import { bancoXPlanilha, type BancoXPlanilha, type MotivoDaDiferenca } from "@/lib/visao/diferencas";

/** Banco × planilha do mês (conciliações feitas à mão em 16/10/2026). */

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}
const motivo = (b: BancoXPlanilha, m: MotivoDaDiferenca) => b.diferencas.find((d) => d.motivo === m);
const motivos = (b: BancoXPlanilha) => b.diferencas.map((d) => d.motivo);
/** O "R$" do toLocaleString vem com espaço que não quebra. */
const txt = (s: string | null | undefined) => (s ?? "").replace(/\s/g, " ");

describe("exemplo FALSO: cada motivo aparece e a conta fecha", () => {
  const v = visao(exemplo2);
  const b = bancoXPlanilha(v);

  it("a conta fecha: banco − planilha = o que os motivos explicam, sem sobra", () => {
    expect(b.sem_explicacao).toEqual({ entradas: 0, saidas: 0 });
    const explicado = b.diferencas.reduce((t, d) => t + (d.na_conta?.entradas ?? 0), 0);
    expect(b.mercado_pago.entradas.banco - b.mercado_pago.entradas.planilha).toBe(explicado);
    expect(b.da_certo).toBe(true);
  });

  it("os motivos, na ordem da tela", () => {
    expect(motivos(b)).toEqual([
      "falta_lancar",
      "depois_da_planilha",
      "alfa_do_mes",
      "cartao_fatura",
      "data_diferente",
      "sem_valor",
      "dobra_na_planilha",
      "dobra_pluggy_mp",
      "bb_nao_usado",
      "centavos",
      "banco_que_nao_ve",
      "agendado",
    ]);
    for (const d of b.diferencas) expect(d.o_que_fazer.length).toBeGreaterThan(10);
  });

  it("falta lançar (antes da última data) × depois da última data da planilha", () => {
    expect(b.planilha_vai_ate).toEqual({ entradas: "2026-10-15", saidas: "2026-10-14" });
    expect(motivo(b, "falta_lancar")!.linhas.map((l) => [l.data, l.valor_cents])).toEqual([["2026-10-08", 35000]]);
    expect(motivo(b, "depois_da_planilha")!.linhas.map((l) => [l.data, l.valor_cents])).toEqual([
      ["2026-10-16", 150000],
      ["2026-10-15", 80000],
    ]);
    expect(motivo(b, "depois_da_planilha")!.titulo).toContain("Entradas vai até 15/10");
  });

  it("ALFA: a soma das liberações do mês e a linha que se espera em 31/10; as liberações ficam aguardando", () => {
    expect(b.alfa).toMatchObject({ liberacoes: 5, soma_cents: 25924, data_da_linha: "2026-10-31", linha: null, situacao: "aguardando" });
    expect(txt(motivo(b, "alfa_do_mes")!.detalhe)).toContain("de 31/10 deve dar R$ 259,24");
    expect(calcularAgora(v).aguardando_do_mes).toEqual({ linhas: 5, valor: 25924 });
  });

  it("cartão: a fatura de R$ 5.267,58 contra as 3 linhas da planilha (R$ 5.267,61), 3 centavos de arredondamento", () => {
    const c = motivo(b, "cartao_fatura")!;
    expect(c.na_conta).toEqual({ entradas: 0, saidas: -3 });
    expect(txt(c.linhas[0]!.nota)).toContain("R$ 5.267,61 — diferença de R$ 0,03, arredondamento");
  });

  it("data diferente: Pix de 01/10 que a planilha tem em 06/10, e a compra no cartão fora do vencimento (07/10)", () => {
    const notas = motivo(b, "data_diferente")!.linhas.map((l) => txt(l.nota));
    expect(notas).toContain("compra no cartão de 23/09: a data deveria ser 07/10, o vencimento da fatura");
    expect(notas.some((n) => n?.includes("na planilha em 06/10 (linha 1209): corrigir para 01/10"))).toBe(true);
  });

  it("sem valor, dobra na planilha (mesmo fornecedor e valor, bancos diferentes) e dobra Pluggy × MP", () => {
    expect(motivo(b, "sem_valor")!.linhas.map((l) => l.linha_da_planilha)).toEqual([1254]);
    expect(motivo(b, "dobra_na_planilha")!.linhas.map((l) => l.linha_da_planilha)).toEqual([1251, 1255]);
    expect(motivo(b, "dobra_pluggy_mp")!.linhas.map((l) => l.id)).toEqual(["mv_FALSO00000000012"]);
  });

  it("BB desde outubro: toda linha marcada como Banco do Brasil vira 'conferir o banco', inclusive a agendada", () => {
    const bb = motivo(b, "bb_nao_usado")!;
    expect(bb.titulo).toBe("Lançada como Banco do Brasil, que não é mais usado — conferir o banco");
    expect(bb.linhas).toHaveLength(6);
    expect(txt(bb.detalhe)).toBe("1 entrada (R$ 5.000,00) + 4 saídas (R$ 8.513,90) + 1 agendada (R$ 1.420,00)");
    expect(motivo(b, "banco_que_nao_ve")!.linhas.map((l) => l.banco)).toEqual(["Asaas", "Cartão Marcos"]);
  });

  it("centavos (até R$ 0,05) casam, com nota", () => {
    const l = v.extrato.find((x) => x.id === "mv_FALSO00000000063")!;
    expect(l.conferencia).toMatchObject({ situacao: "conferido", linha_da_planilha: 1256, diferenca_cents: -2 });
    expect(txt(motivo(b, "centavos")!.linhas[0]!.nota)).toContain("banco R$ 1.712,60 × planilha R$ 1.712,62");
  });

  it("no mês passado o BB ainda era usado: vai para 'banco que o painel não vê'", () => {
    const set = bancoXPlanilha(v, "2026-09");
    expect(motivos(set)).not.toContain("bb_nao_usado");
  });
});
