import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { calcularAgora } from "@/lib/visao/contas";
import { escritoNaPlanilha } from "@/lib/visao/nao-lancado";
import { DO_BANCO } from "@/lib/visao/regua-da-planilha";
import { taxaDoMes } from "@/lib/visao/taxa-do-mercado-pago";
import type { FonteDaLinha, LinhaDoExtrato } from "@/lib/visao/tipos";

/**
 * Painel × planilha de outubro (conciliação de 27/10/2026), com linhas FALSAS:
 * - o "dos quais da obra" conta também a compra da obra no cartão que entra na soma pela linha do banco;
 * - o "Escrito na planilha" diz quanto dele é agendado para depois de hoje (não saiu do banco);
 * - a taxa do Mercado Pago para em hoje, como o Entrou (a liberação de 28/10 ainda não caiu).
 */

const base = (() => {
  const v = validarRetrato(exemplo2);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
})();

const HOJE = "2026-10-27";
let seq = 0;

function l(fonte: FonteDaLinha, data: string, valor_cents: number, direcao: "entrada" | "saida", x: Partial<LinhaDoExtrato> = {}): LinhaDoExtrato {
  const doBanco = DO_BANCO.has(fonte);
  seq++;
  return {
    id: `cc${seq}`,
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
    conferencia: { situacao: doBanco ? "nao_conferido" : "conferido", por: null, em: null, par: null, linha_da_planilha: doBanco ? null : 1000 + seq, par_ids: [], lancamento: null },
    na_soma: true,
    motivo_fora: null,
    possivel_dobra_com: [],
    agregada: false,
    atribuicao: null,
    grupo: null,
    ...x,
  };
}

const naTela = (extrato: LinhaDoExtrato[]): Visao => ({ ...base, hoje: HOJE, saldos: null, extrato });

describe("dos quais da obra", () => {
  it("soma a linha da Obra e a compra no cartão casada com a Obra (que conta pelo banco)", () => {
    const daObra = l("planilha_obra", "2026-10-05", 231800, "saida");
    const espelho = l("planilha_obra", "2026-10-07", 98000, "saida", { na_soma: false, motivo_fora: "espelho_do_banco" });
    const cartao = l("pluggy_cartao", "2026-10-02", 98000, "saida", { operacao: "cartao" });
    cartao.conferencia = { ...cartao.conferencia, par: "casou", par_ids: [espelho.id] };
    const outra = l("pluggy_cartao", "2026-10-25", 187450, "saida", { operacao: "cartao" });
    expect(calcularAgora(naTela([daObra, espelho, cartao, outra])).obra_do_mes).toBe(231800 + 98000);
  });
});

describe("Escrito na planilha", () => {
  it("separa o agendado para depois de hoje", () => {
    const pago = l("planilha_saidas", "2026-10-05", 312700, "saida");
    const agendado = l("planilha_saidas", "2026-10-30", 1200000, "saida", { situacao: "prevista", na_soma: false, motivo_fora: "prevista" });
    const n = escritoNaPlanilha(naTela([pago, agendado]), "2026-10", { entradas: null, saidas: null });
    expect(n.saidas).toEqual({ valor_cents: 1512700, linhas: 2, agendado_cents: 1200000 });
    expect(n.entradas.agendado_cents).toBe(0);
  });
});

describe("taxa do Mercado Pago", () => {
  it("para em hoje: a liberação de 28/10 fica de fora, como no Entrou", () => {
    const hoje = l("mercado_pago", "2026-10-27", 4801, "entrada", { bruto_cents: 5000, taxa_cents: 199, taxa_de: "descricao_do_hub", operacao: "cartao" });
    const amanha = l("mercado_pago", "2026-09-28", 4801, "entrada", { data_no_caixa: "2026-10-28", bruto_cents: 5000, taxa_cents: 199, taxa_de: "descricao_do_hub", operacao: "cartao" });
    const t = taxaDoMes(naTela([hoje, amanha]), "2026-10");
    expect(t.recebimentos.map((r) => r.id)).toEqual([hoje.id]);
    expect(t.medidos.liquido_cents).toBe(4801);
  });
});
