import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { calcularAgora } from "@/lib/visao/contas";
import { bancoXPlanilha } from "@/lib/visao/diferencas";
import { contarUmaVez } from "@/lib/visao/mesmo-dinheiro";
import { aplicarRegua, DO_BANCO } from "@/lib/visao/regua-da-planilha";
import type { FonteDaLinha, LinhaDoExtrato } from "@/lib/visao/tipos";

/**
 * O mesmo dinheiro nas duas fontes do banco (27/10/2026): R$ 1.500 em espécie depositados no Mercado Pago em
 * 05/10 viraram "Depósito" no Pluggy (00:03:35) e "Pagamento recebido · boleto" no Mercado Pago (00:03:33, liberado em
 * 19/10). A virada de 14/10 é pelo dia no caixa, então as duas linhas entraram na soma. Linhas FALSAS, só valores e horas.
 */

const base = (() => {
  const v = validarRetrato(exemplo2);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
})();

const HOJE = "2026-10-27";
const VIRADA = "2026-10-14";
let seq = 0;

function l(fonte: FonteDaLinha, data: string, valor_cents: number, x: Partial<LinhaDoExtrato> = {}): LinhaDoExtrato {
  const doBanco = DO_BANCO.has(fonte);
  seq++;
  return {
    id: `md${seq}`,
    fonte,
    banco: "Mercado Pago",
    conta: doBanco ? "conta_corrente" : null,
    data,
    data_no_caixa: data,
    ocorrido_em: null,
    direcao: "entrada",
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

/** O depósito em espécie de 05/10: o Pluggy casado com a linha 1497 da planilha e o boleto do Mercado Pago sem par. */
function deposito(horaDoBoleto = "2026-10-06T00:03:33.000Z") {
  const planilha = l("planilha_entradas", "2026-10-05", 150000, { na_soma: false, motivo_fora: "espelho_do_banco" });
  const pluggy = l("pluggy_conta", "2026-10-05", 150000, { operacao: "outro", ocorrido_em: "2026-10-06T00:03:35.481Z" });
  const boleto = l("mercado_pago", "2026-10-05", 150000, { operacao: "boleto", data_no_caixa: "2026-10-19", ocorrido_em: horaDoBoleto });
  pluggy.conferencia = { ...pluggy.conferencia, situacao: "conferido", por: "planilha", par: "casou", par_ids: [planilha.id] };
  planilha.conferencia = { ...planilha.conferencia, par: "casou", par_ids: [pluggy.id], linha_da_planilha: 1497 };
  boleto.conferencia = { ...boleto.conferencia, par: "sem_par" };
  pluggy.possivel_dobra_com = [boleto.id];
  boleto.possivel_dobra_com = [pluggy.id];
  return { planilha, pluggy, boleto };
}

const naTela = (extrato: LinhaDoExtrato[]): Visao => ({ ...base, hoje: HOJE, saldos: null, extrato: aplicarRegua(contarUmaVez(extrato, VIRADA), HOJE) });
const porId = (v: Visao, id: string) => v.extrato.find((x) => x.id === id)!;

describe("o boleto pago antes da virada para o Mercado Pago e liberado depois", () => {
  it("conta uma vez só: fica a linha que casou com a planilha e o boleto sai da soma", () => {
    const { planilha, pluggy, boleto } = deposito();
    const v = naTela([planilha, pluggy, boleto]);
    expect(porId(v, pluggy.id).na_soma).toBe(true);
    expect(porId(v, boleto.id).na_soma).toBe(false);
    expect(porId(v, boleto.id).motivo_fora).toBe("mesmo_dinheiro_na_outra_fonte");
    expect(calcularAgora(v).mes.entradas).toBe(150000);
  });

  it("deixa de avisar 'contado duas vezes' e some da aba Diferenças", () => {
    const { planilha, pluggy, boleto } = deposito();
    const v = naTela([planilha, pluggy, boleto]);
    expect(calcularAgora(v).dobras_do_mes).toBe(0);
    const b = bancoXPlanilha(v, "2026-10");
    expect(b.diferencas.find((d) => d.motivo === "dobra_pluggy_mp")).toBeUndefined();
  });

  it("horas longe (mais de 2 minutos) continuam como possível dobra, na soma, até alguém conferir", () => {
    const { planilha, pluggy, boleto } = deposito("2026-10-06T00:10:00.000Z");
    const v = naTela([planilha, pluggy, boleto]);
    expect(porId(v, boleto.id).na_soma).toBe(true);
    expect(calcularAgora(v).mes.entradas).toBe(300000);
    expect(calcularAgora(v).dobras_do_mes).toBe(2);
  });

  it("sem a hora em alguma das duas, não mexe", () => {
    const { planilha, pluggy, boleto } = deposito();
    boleto.ocorrido_em = null;
    expect(contarUmaVez([planilha, pluggy, boleto], VIRADA).every((x) => x.motivo_fora !== "mesmo_dinheiro_na_outra_fonte")).toBe(true);
  });

  it("as duas antes da virada (a possível dobra de sempre): segue marcada e na soma", () => {
    const { planilha, pluggy, boleto } = deposito();
    boleto.data_no_caixa = "2026-10-05";
    const v = naTela([planilha, pluggy, boleto]);
    expect(porId(v, boleto.id).na_soma).toBe(true);
    expect(calcularAgora(v).dobras_do_mes).toBe(2);
  });

  it("sem a data da virada no retrato, não mexe", () => {
    const { planilha, pluggy, boleto } = deposito();
    expect(contarUmaVez([planilha, pluggy, boleto], null)).toEqual([planilha, pluggy, boleto]);
  });
});
