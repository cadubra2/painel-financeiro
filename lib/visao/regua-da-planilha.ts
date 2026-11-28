import { casarComPlanilha } from "./casar-com-planilha";
import { fimDoMes, normalizar } from "./contas";
import type { Conferencia, Data, FonteDaLinha, LinhaDoExtrato, MotivoFora, ReguaDoPar } from "./tipos";

/**
 * A régua de "conferido" do painel, a mesma para o 1.x e o 2.x (conciliação de 16/10/2026). Ela só SOBE a
 * conferência: o que o coletor ou o hub já deram como conferido continua conferido, e o descartado fica descartado.
 *
 * 1. Vale o par que já veio (`par_ids`: o coletor casa a compra com as parcelas, o valor bruto…).
 * 2. Pix, boleto e o resto: um para um (casar-com-planilha.ts: mesmo valor ±R$ 0,05, ±3 dias; o cartão no vencimento).
 * 3. Assinatura ALFA no cartão do Mercado Pago: a SOMA das liberações do mês contra a linha "ALFA Mercado Pago" do
 *    último dia do mês, com folga de R$ 1. Até o fim do mês, sem a linha, a liberação fica "aguardando".
 */

export const DO_BANCO = new Set<FonteDaLinha>(["mercado_pago", "pluggy_conta", "pluggy_cartao"]);
export const DA_PLANILHA = new Set<FonteDaLinha>(["planilha_entradas", "planilha_saidas", "planilha_obra"]);
export const FOLGA_DO_TOTAL_ALFA_CENTS = 100;

/** Fora do par com a planilha: o pagamento da fatura, a entrada do Pluggy que o Mercado Pago já traz, a removida. */
const SEM_PAR: MotivoFora[] = [
  "transferencia_cartao",
  "entrada_pluggy_depois_do_corte",
  "mesmo_dinheiro_na_outra_fonte",
  "removida_pelo_banco",
  "descartado_na_conferencia",
];

/** A coluna BANCO da planilha diz Mercado Pago (ou está vazia): é o lado que o extrato enxerga. */
export function ehDoMercadoPago(banco: string | null): boolean {
  return !banco || normalizar(banco).includes("mercado");
}

export function bancoQueCasa(l: LinhaDoExtrato): boolean {
  return (
    DO_BANCO.has(l.fonte) &&
    l.natureza === "movimento" &&
    l.situacao !== "removida" &&
    l.conferencia.situacao !== "descartado" &&
    !(l.motivo_fora && SEM_PAR.includes(l.motivo_fora))
  );
}

export function planilhaQueCasa(l: LinhaDoExtrato): boolean {
  return DA_PLANILHA.has(l.fonte) && l.situacao === "registrada" && l.valor_cents > 0 && ehDoMercadoPago(l.banco);
}

/** A linha mensal do cartão ALFA ("ALFA · cartão do mês (Mercado Pago)", a coluna CLIENTE = ALFA). */
export function ehLinhaAlfaDoMes(l: LinhaDoExtrato): boolean {
  return l.fonte === "planilha_entradas" && ehDoMercadoPago(l.banco) && /cart[aã]o do m[eê]s/i.test(l.descricao);
}

/**
 * Dinheiro de venda no cartão que o Mercado Pago libera depois: a "Liberação de dinheiro" do Pluggy, ou a venda do
 * Mercado Pago direto que caiu no caixa em outro dia (ou é assinatura). A consulta paga por link de cartão cai no
 * mesmo dia e vai um para um.
 */
export function ehLiberacaoDoCartao(l: LinhaDoExtrato): boolean {
  if (l.direcao !== "entrada") return false;
  if (l.operacao === "liberacao_mp") return true;
  return (
    l.fonte === "mercado_pago" &&
    l.operacao === "cartao" &&
    (l.data !== l.data_no_caixa || l.categoria?.tipo_de_entrada === "alfa" || /assinatura/i.test(l.descricao))
  );
}

interface Achado {
  par_ids: string[];
  linha: number | null;
  regua: ReguaDoPar;
  diferenca: number;
  situacao: "conferido" | "aguardando" | "nao_conferido";
}

export function aplicarRegua(extrato: LinhaDoExtrato[], hoje: Data): LinhaDoExtrato[] {
  const porId = new Map(extrato.map((l) => [l.id, l] as const));
  const banco = extrato.filter(bancoQueCasa);
  const livres = extrato.filter(planilhaQueCasa);
  // A linha ALFA do mês pode já estar lançada com a data de 31/10 (prevista até lá).
  const linhasAlfa = extrato.filter((l) => ehLinhaAlfaDoMes(l) && l.valor_cents > 0);
  const ehAlfa = new Set(linhasAlfa.map((l) => l.id));
  const achado = new Map<string, Achado>();
  const usadas = new Set<string>();

  // 1. o par que já veio (menos a linha ALFA do mês: quem decide é a soma, no passo 3)
  for (const b of banco) {
    const ps = b.conferencia.par_ids.map((id) => porId.get(id)).filter((p): p is LinhaDoExtrato => !!p && DA_PLANILHA.has(p.fonte) && !ehAlfa.has(p.id));
    if (ps.length === 0) continue;
    ps.forEach((p) => usadas.add(p.id));
    achado.set(b.id, {
      par_ids: ps.map((p) => p.id),
      linha: ps[0]!.conferencia.linha_da_planilha,
      regua: b.fonte === "pluggy_cartao" ? "cartao" : "um_a_um",
      diferenca: b.valor_cents - ps.reduce((t, p) => t + p.valor_cents, 0),
      situacao: "conferido",
    });
  }

  // 2. um para um, com as linhas que sobraram
  const casou = casarComPlanilha(
    banco
      .filter((b) => !achado.has(b.id))
      .map((b) => ({ id: b.id, direcao: b.direcao, valor_cents: b.valor_cents, datas: [b.data, b.data_no_caixa], cartao: b.fonte === "pluggy_cartao" })),
    livres
      .filter((p) => !usadas.has(p.id) && !ehAlfa.has(p.id))
      .map((p) => ({ id: p.id, linha: p.conferencia.linha_da_planilha, direcao: p.direcao, valor_cents: p.valor_cents, data: p.data })),
  );
  for (const [id, p] of casou) {
    const b = porId.get(id)!;
    achado.set(id, {
      par_ids: [p.id],
      linha: p.linha,
      regua: b.fonte === "pluggy_cartao" ? "cartao" : "um_a_um",
      diferenca: b.valor_cents - p.valor_cents,
      situacao: "conferido",
    });
  }

  // 3. ALFA: a soma das liberações do mês contra a linha do último dia
  const porMes = new Map<string, LinhaDoExtrato[]>();
  for (const b of banco) {
    if (achado.has(b.id) || !ehLiberacaoDoCartao(b)) continue;
    const mes = b.data_no_caixa.slice(0, 7);
    porMes.set(mes, [...(porMes.get(mes) ?? []), b]);
  }
  for (const [mes, xs] of porMes) {
    const soma = xs.reduce((t, x) => t + x.valor_cents, 0);
    const linha = linhaAlfaDoMes(linhasAlfa, mes, soma);
    const bateu = !!linha && Math.abs(soma - linha.valor_cents) <= FOLGA_DO_TOTAL_ALFA_CENTS;
    const situacao = bateu ? "conferido" : !linha && fimDoMes(mes) >= hoje ? "aguardando" : "nao_conferido";
    for (const x of xs) {
      achado.set(x.id, {
        par_ids: bateu ? [linha.id] : [],
        linha: bateu ? linha.conferencia.linha_da_planilha : null,
        regua: "alfa_do_mes",
        diferenca: bateu ? soma - linha.valor_cents : 0,
        situacao,
      });
    }
  }

  // O outro lado: a linha da planilha aponta as transações que casaram com ela.
  const doOutroLado = new Map<string, string[]>();
  for (const [id, a] of achado) if (a.situacao === "conferido") for (const p of a.par_ids) doOutroLado.set(p, [...(doOutroLado.get(p) ?? []), id]);

  return extrato.map((l) => {
    const a = achado.get(l.id);
    if (a) return { ...l, conferencia: conferenciaDoBanco(l.conferencia, a) };
    const outros = doOutroLado.get(l.id);
    if (outros) return { ...l, conferencia: { ...l.conferencia, par: l.conferencia.par === "antes_do_banco" ? "antes_do_banco" : "casou", par_ids: [...new Set([...l.conferencia.par_ids, ...outros])] } };
    return l;
  });
}

/** A linha "ALFA Mercado Pago" do mês: entre as do mês, a de valor mais perto da soma. */
export function linhaAlfaDoMes(linhas: LinhaDoExtrato[], mes: string, soma: number): LinhaDoExtrato | null {
  const doMes = linhas.filter((l) => l.data.slice(0, 7) === mes);
  doMes.sort((a, b) => Math.abs(a.valor_cents - soma) - Math.abs(b.valor_cents - soma) || b.data.localeCompare(a.data));
  return doMes[0] ?? null;
}

function conferenciaDoBanco(c: Conferencia, a: Achado): Conferencia {
  const doHub = c.situacao === "conferido" && c.por === "hub";
  if (a.situacao !== "conferido") {
    return { ...c, situacao: doHub ? "conferido" : a.situacao, regua: a.regua, diferenca_cents: 0 };
  }
  return {
    ...c,
    situacao: "conferido",
    por: doHub ? "hub" : "planilha",
    par: c.par === "antes_do_banco" ? "antes_do_banco" : "casou",
    linha_da_planilha: a.linha ?? c.linha_da_planilha,
    par_ids: [...new Set([...a.par_ids, ...c.par_ids.filter((id) => !a.par_ids.includes(id))])],
    regua: a.regua,
    diferenca_cents: a.diferenca,
  };
}
