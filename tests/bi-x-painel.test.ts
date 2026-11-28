import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { bancoXPlanilha, podeSerParDeDataDiferente } from "@/lib/visao/diferencas";
import { casouPelaFolgaDeCentavo, escritoNaPlanilha, lancadaAteTexto, lancadoXNaoLancado } from "@/lib/visao/nao-lancado";
import { aplicarRegua, DO_BANCO } from "@/lib/visao/regua-da-planilha";
import type { FonteDaLinha, LinhaDoExtrato } from "@/lib/visao/tipos";

/**
 * BI × painel × planilha: as regras que fazem o "lançado na planilha" do painel bater com o relatório de BI
 * (par de "data diferente", folga de centavo, o escrito na planilha). Linhas FALSAS, sem nome.
 */

const base = (() => {
  const v = validarRetrato(exemplo2);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
})();

const HOJE = "2026-10-20";
let seq = 0;

function l(fonte: FonteDaLinha, data: string, valor_cents: number, direcao: "entrada" | "saida", x: Partial<LinhaDoExtrato> = {}): LinhaDoExtrato {
  const doBanco = DO_BANCO.has(fonte);
  seq++;
  return {
    id: `bi${seq}`,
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

const comoNaTela = (extrato: LinhaDoExtrato[]): Visao => ({ ...base, hoje: HOJE, saldos: null, extrato: aplicarRegua(extrato, HOJE) });

describe("até quando a planilha está lançada", () => {
  it("diz o dia, junto ou separado por aba", () => {
    expect(lancadaAteTexto({ entradas: "2026-10-14", saidas: "2026-10-14" }, "2026")).toBe("planilha lançada até 14/10");
    expect(lancadaAteTexto({ entradas: "2026-10-14", saidas: "2026-10-15" }, "2026")).toBe("Entradas lançadas até 14/10; Saídas até 15/10");
    expect(lancadaAteTexto({ entradas: null, saidas: null }, "2026")).toBeNull();
  });
});

describe("quem pode ser par de \"data diferente\"", () => {
  const setembroNaSoma = l("planilha_entradas", "2026-09-18", 300000, "entrada");
  it("não: a linha que já conta na soma de outro mês", () => {
    expect(podeSerParDeDataDiferente(setembroNaSoma, "2026-10")).toBe(false);
    expect(podeSerParDeDataDiferente(setembroNaSoma, "2026-09")).toBe(true);
  });
  it("não: a linha já casada com outra transação", () => {
    const casada = l("planilha_entradas", "2026-10-03", 300000, "entrada", { na_soma: false, motivo_fora: "espelho_do_banco" });
    casada.conferencia = { ...casada.conferencia, par: "casou", par_ids: ["outra"] };
    expect(podeSerParDeDataDiferente(casada, "2026-10")).toBe(false);
  });
  it("sim: sem par, fora de toda soma — mas a sugestão de corrigir a data não faz o Pix contar como lançado", () => {
    const fora = l("planilha_entradas", "2026-09-20", 77700, "entrada", { na_soma: false, motivo_fora: "antes_do_inicio_no_banco" });
    expect(podeSerParDeDataDiferente(fora, "2026-10")).toBe(true);
    const pix = l("pluggy_conta", "2026-10-05", 77700, "entrada");
    const v = comoNaTela([pix, fora, l("planilha_entradas", "2026-10-14", 1000, "entrada")]);
    const b = bancoXPlanilha(v);
    expect(b.diferencas.find((d) => d.motivo === "data_diferente")!.linhas.map((x) => x.id)).toEqual([pix.id]);
    expect(lancadoXNaoLancado(v, b).onde.get(pix.id)).toBe("falta_lancar");
  });
});

describe("folga de centavo", () => {
  it("casou pela folga só com diferença de 1 a 5 centavos, num par um para um", () => {
    const p = l("planilha_obra", "2026-10-09", 2549, "saida");
    const b = l("pluggy_conta", "2026-10-09", 2548, "saida", {});
    b.conferencia = { ...b.conferencia, situacao: "conferido", par_ids: [p.id] };
    expect(casouPelaFolgaDeCentavo(p, [b])).toBe(true);
    expect(casouPelaFolgaDeCentavo(p, [{ ...b, valor_cents: 2549 }])).toBe(false);
    expect(casouPelaFolgaDeCentavo(p, [{ ...b, valor_cents: 2543 }])).toBe(false);
    expect(casouPelaFolgaDeCentavo(p, [{ ...b, conferencia: { ...b.conferencia, situacao: "nao_conferido" } }])).toBe(false);
    expect(casouPelaFolgaDeCentavo(p, [])).toBe(false);
  });
});

describe("escrito na planilha", () => {
  it("o mês inteiro, todos os bancos, inclusive o agendado; sem a linha sem data de pagamento", () => {
    const v: Visao = {
      ...base,
      hoje: HOJE,
      extrato: [
        l("planilha_entradas", "2026-10-02", 10000, "entrada", { banco: "Banco do Brasil" }),
        l("planilha_entradas", "2026-10-25", 20000, "entrada", { situacao: "prevista", na_soma: false }),
        l("planilha_entradas", "2026-10-05", 40000, "entrada", { situacao: "prevista", na_soma: false }),
        l("planilha_entradas", "2026-09-30", 80000, "entrada"),
        l("pluggy_conta", "2026-10-02", 10000, "entrada"),
      ],
    };
    expect(escritoNaPlanilha(v, "2026-10", { entradas: null, saidas: null }).entradas).toMatchObject({ valor_cents: 30000, linhas: 2 });
  });
});
