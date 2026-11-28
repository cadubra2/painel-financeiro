import { dia } from "@/lib/formato";
import { CENTAVOS_DE_FOLGA, DIAS_DA_FATURA } from "./casar-com-planilha";
import { fimDoMes } from "./contas";
import { ehDistribuicao } from "./distribuicao";
import { bancoXPlanilha, diaDoVencimento, type BancoXPlanilha, type MotivoDaDiferenca } from "./diferencas";
import { DA_PLANILHA, DO_BANCO } from "./regua-da-planilha";
import type { Data, Direcao, LinhaDoExtrato, Visao } from "./tipos";

/**
 * Lançado na planilha × passou no banco e ainda não foi lançado, no mês (19/10/2026). A Júlia lança a
 * planilha em lote, até 7 dias depois: até lá o mês parece atrasado (falta linha) ou em dobro (banco e planilha os dois
 * na soma). Aqui cada real do "Entrou" e do "Saiu" da tela Agora cai num lugar só:
 *
 * - lançado: linha da planilha na soma (os bancos que o painel não vê também) ou transação do banco conferida (o espelho
 *   dela na planilha fica fora da soma);
 * - falta lançar: passou no banco e ainda não tem linha — os motivos "falta lançar" e "depois da última data" da aba
 *   Diferenças, para as duas telas dizerem o mesmo. A compra no cartão vai para a planilha no vencimento da fatura;
 * - ALFA do fim do mês: liberações das assinaturas ALFA no cartão do Mercado Pago, que a Júlia lança numa linha só no
 *   último dia do mês. Não é atraso;
 * - em dobro: dinheiro que outra linha da soma já conta (Pluggy × Mercado Pago; banco e planilha os dois na soma; a
 *   planilha com o mesmo valor em outra data do mês). Continua na soma (o painel não desconta), mas não falta lançar.
 *
 * lancado + falta_lancar + alfa_do_fim_do_mes + em_dobro = o Entrou / Saiu da tela (`na_soma`, por `data_no_caixa`).
 * O Saiu não tem a distribuição aos sócios (distribuicao.ts): ela fica de fora daqui também.
 * Só banco e planilha: no modo "só o grupo" não há o que separar.
 */

export const DIAS_DO_LOTE = 7;
/**
 * A fatura fecha alguns dias antes do vencimento, e o retrato não traz o dia do fechamento. Contando 10 dias, a compra
 * feita entre o fechamento e o vencimento vai para a fatura seguinte e nunca é dada como atrasada antes da hora.
 */
export const DIAS_ANTES_DO_VENCIMENTO = 10;
/** Quantos itens a tela Agora mostra; o resto fica no Extrato. */
export const ITENS_NA_LISTA = 8;

export type Meio = "pix" | "boleto" | "cartao" | "venda_no_cartao" | "liberacao_mp" | "transferencia" | "tarifa" | "rendimento" | "outro";

export const MEIO: Record<Meio, string> = {
  pix: "Pix",
  boleto: "Boleto",
  cartao: "Cartão de crédito",
  venda_no_cartao: "Venda no cartão",
  liberacao_mp: "Liberação do Mercado Pago",
  transferencia: "Transferência",
  tarifa: "Tarifa",
  rendimento: "Rendimento",
  outro: "Outro",
};

/** Sem nome nem descrição: data, valor e meio bastam para a Júlia achar no extrato do banco. */
export interface QueFalta {
  id: string;
  data: Data;
  direcao: Direcao;
  valor_cents: number;
  meio: Meio;
  fonte: "Mercado Pago" | "Pluggy";
  /** Compra no cartão: o vencimento da fatura em que ela deve cair. null = não é cartão, ou o dia do vencimento não se sabe. */
  vencimento: Data | null;
  /** Até quando a linha está no prazo do lote: a data + 7 dias; no cartão, o vencimento + 7. */
  lancar_ate: Data;
  atrasado: boolean;
}

export interface Parte {
  valor_cents: number;
  linhas: number;
}

export interface LadoDoMes {
  /** O Entrou (ou o Saiu) da tela: tudo o que está na soma no mês. */
  total: Parte;
  lancado: Parte;
  falta_lancar: Parte & { atrasadas: number; valor_atrasado: number };
  alfa_do_fim_do_mes: Parte;
  em_dobro: Parte;
}

/**
 * O que está ESCRITO na planilha no mês, somado como o BI soma (BI × painel, 20/10/2026): o valor da própria planilha,
 * não o do banco. Entradas = 4. Entradas; saídas = 5. Saídas (o BI não lê a 11. Obra). Pela data do recebimento ou do
 * pagamento, o mês inteiro, inclusive o agendado para depois de hoje; a linha sem data de pagamento fica de fora.
 * Todos os bancos (Banco do Brasil, Asaas, cartões dos sócios também).
 */
export interface NaPlanilha {
  /** `agendado_cents`: a parte agendada para depois de hoje (ainda não saiu do banco). */
  entradas: Parte & { agendado_cents: number };
  saidas: Parte & { agendado_cents: number };
  /** A última data lançada (não agendada) até hoje: "planilha lançada até 14/10". Saídas com a Obra, como a aba Diferenças. */
  lancada_ate: { entradas: Data | null; saidas: Data | null };
}

export function escritoNaPlanilha(v: Visao, mes: string, lancada_ate: NaPlanilha["lancada_ate"]): NaPlanilha {
  const de = `${mes}-01`;
  const fim = fimDoMes(mes);
  const parte = (fonte: LinhaDoExtrato["fonte"]): Parte & { agendado_cents: number } => {
    const agendada = (l: LinhaDoExtrato) => l.situacao === "prevista" && l.data > v.hoje;
    const ls = v.extrato.filter((l) => l.fonte === fonte && l.data >= de && l.data <= fim && (l.situacao === "registrada" || agendada(l)));
    const soma = (xs: LinhaDoExtrato[]) => xs.reduce((t, l) => t + l.valor_cents, 0);
    return { valor_cents: soma(ls), linhas: ls.length, agendado_cents: soma(ls.filter(agendada)) };
  };
  return { entradas: parte("planilha_entradas"), saidas: parte("planilha_saidas"), lancada_ate };
}

/** "planilha lançada até 14/10", ou com as duas datas quando Entradas e Saídas param em dias diferentes. */
export function lancadaAteTexto(a: NaPlanilha["lancada_ate"], ano: string): string | null {
  if (!a.entradas && !a.saidas) return null;
  if (a.entradas === a.saidas) return `planilha lançada até ${dia(a.entradas, ano)}`;
  return [a.entradas && `Entradas lançadas até ${dia(a.entradas, ano)}`, a.saidas && `Saídas até ${dia(a.saidas, ano)}`].filter(Boolean).join("; ");
}

export type OndeFica = "lancado" | "falta_lancar" | "alfa_do_fim_do_mes" | "em_dobro";

export interface LancadoXNaoLancado {
  de: Data;
  ate: Data;
  /** O último dia do mês: a data da linha "ALFA Mercado Pago". */
  alfa_lancar_em: Data;
  entradas: LadoDoMes;
  saidas: LadoDoMes;
  /** O que falta lançar, das duas direções: os atrasados primeiro e, dentro de cada grupo, o mais antigo primeiro. */
  faltam: QueFalta[];
  /** id → onde a linha ficou (para os testes e para quem quiser ligar ao Extrato). */
  onde: Map<string, OndeFica>;
  /** O total escrito na planilha no mês (o número do BI) e até que dia ela está lançada. */
  na_planilha: NaPlanilha;
}

const DIA_MS = 86_400_000;
const maisDias = (d: Data, n: number): Data => new Date(Date.parse(`${d}T12:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);

const ehCompraNoCartao = (l: LinhaDoExtrato) => l.direcao === "saida" && (l.fonte === "pluggy_cartao" || l.conta === "cartao_credito");

export function meioDe(l: LinhaDoExtrato): Meio {
  if (ehCompraNoCartao(l)) return "cartao";
  switch (l.operacao) {
    case "pix":
    case "boleto":
    case "liberacao_mp":
    case "transferencia":
    case "tarifa":
    case "rendimento":
      return l.operacao;
    case "cartao":
      return "venda_no_cartao";
    default:
      return "outro";
  }
}

/** O vencimento da fatura em que cai a compra: o primeiro dia `diaV` a pelo menos 10 dias da compra. */
export function vencimentoDaCompra(compra: Data, diaV: number): Data {
  const desde = maisDias(compra, DIAS_ANTES_DO_VENCIMENTO);
  for (let n = 0; ; n++) {
    const base = new Date(Date.UTC(Number(compra.slice(0, 4)), Number(compra.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
    const fim = fimDoMes(base);
    const venc = `${base}-${String(Math.min(diaV, Number(fim.slice(8, 10)))).padStart(2, "0")}`;
    if (venc >= desde) return venc;
  }
}

/**
 * A linha da planilha e a(s) transação(ões) do banco que a régua do painel casou diferem só pela folga de centavo
 * (1 a 5 centavos). O coletor, que casa pelo valor exato, deixou as duas na soma; o painel deu o par como casado.
 * O mesmo par não pode estar casado e "em dobro" ao mesmo tempo (linhas 345/346 da Obra, BI × painel, 20/10/2026).
 */
export function casouPelaFolgaDeCentavo(planilha: LinhaDoExtrato, bancos: LinhaDoExtrato[]): boolean {
  return (
    bancos.length > 0 &&
    bancos.every((b) => {
      const centavos = Math.abs(b.valor_cents - planilha.valor_cents);
      return b.conferencia.situacao === "conferido" && b.conferencia.par_ids.length === 1 && b.conferencia.par_ids[0] === planilha.id && centavos > 0 && centavos <= CENTAVOS_DE_FOLGA;
    })
  );
}

/** Banco × planilha do mês já calculado (a tela Agora usa o mesmo nos dois blocos); sem ele, calcula. */
export function lancadoXNaoLancado(v: Visao, b: BancoXPlanilha = bancoXPlanilha(v)): LancadoXNaoLancado {
  const porId = new Map(v.extrato.map((l) => [l.id, l] as const));
  // A distribuição aos sócios não está no Saiu (18/11/2026): não entra aqui, nem como "falta lançar".
  const doMes = v.extrato.filter(
    (l) => l.na_soma && !ehDistribuicao(l) && l.data_no_caixa >= b.de && l.data_no_caixa <= b.ate && (DO_BANCO.has(l.fonte) || DA_PLANILHA.has(l.fonte)),
  );
  const noMes = new Set(doMes.map((l) => l.id));

  // O motivo de cada transação do banco, como a aba Diferenças diz (o primeiro, na ordem da tela).
  const motivo = new Map<string, MotivoDaDiferenca>();
  const parDaData = new Map<string, string>();
  for (const d of b.diferencas) {
    for (const x of d.linhas) {
      if (x.lado !== "banco" || motivo.has(x.id)) continue;
      motivo.set(x.id, d.motivo);
      if (x.par_id) parDaData.set(x.id, x.par_id);
    }
  }

  const ondeFica = (l: LinhaDoExtrato): OndeFica => {
    if (DA_PLANILHA.has(l.fonte)) {
      // A régua achou o par no banco e as duas estão na soma do mês: o banco já conta este dinheiro. Menos quando o par
      // só não veio do coletor por centavo (a régua do painel casa até R$ 0,05): aí o par está casado, não em dobro.
      const bancos = l.conferencia.par_ids.map((id) => porId.get(id)).filter((b): b is LinhaDoExtrato => !!b && noMes.has(b.id) && DO_BANCO.has(b.fonte));
      if (bancos.length === 0 || casouPelaFolgaDeCentavo(l, bancos)) return "lancado";
      return "em_dobro";
    }
    const m = motivo.get(l.id);
    if (m === "dobra_pluggy_mp") return "em_dobro";
    if (m === "falta_lancar" || m === "depois_da_planilha") return "falta_lancar";
    if (l.conferencia.regua === "alfa_do_mes" && l.conferencia.situacao !== "conferido") return "alfa_do_fim_do_mes";
    // Lançada com outra data: se a linha da planilha está na soma deste mês, é o mesmo dinheiro duas vezes. Fora disso,
    // a sugestão "corrigir a data" não faz a transação contar como lançada (BI × painel, 20/10/2026).
    if (m === "data_diferente") return noMes.has(parDaData.get(l.id) ?? "") ? "em_dobro" : "falta_lancar";
    if (l.conferencia.situacao === "conferido") return "lancado";
    // Compra no cartão sem linha própria, dentro de uma fatura que bate pela soma.
    if (m === "cartao_fatura") return "lancado";
    return "falta_lancar";
  };

  // O dia do vencimento do cartão: pelo saldo, ou pelas linhas da planilha das compras já conferidas.
  const linhasDoCartao = v.extrato
    .filter((l) => l.fonte === "pluggy_cartao" && l.conferencia.situacao === "conferido")
    .flatMap((l) => l.conferencia.par_ids.map((id) => porId.get(id)))
    .filter((p): p is LinhaDoExtrato => !!p && DA_PLANILHA.has(p.fonte));
  const diaV = diaDoVencimento(v, linhasDoCartao);

  const vazio = (): LadoDoMes => ({
    total: { valor_cents: 0, linhas: 0 },
    lancado: { valor_cents: 0, linhas: 0 },
    falta_lancar: { valor_cents: 0, linhas: 0, atrasadas: 0, valor_atrasado: 0 },
    alfa_do_fim_do_mes: { valor_cents: 0, linhas: 0 },
    em_dobro: { valor_cents: 0, linhas: 0 },
  });
  const lados: Record<Direcao, LadoDoMes> = { entrada: vazio(), saida: vazio() };
  const onde = new Map<string, OndeFica>();
  const faltam: QueFalta[] = [];

  for (const l of doMes) {
    const o = ondeFica(l);
    onde.set(l.id, o);
    const lado = lados[l.direcao];
    for (const p of [lado.total, lado[o]]) {
      p.valor_cents += l.valor_cents;
      p.linhas++;
    }
    if (o !== "falta_lancar") continue;
    const meio = meioDe(l);
    const vencimento = meio === "cartao" && diaV !== null ? vencimentoDaCompra(l.data, diaV) : null;
    const lancar_ate = maisDias(meio !== "cartao" ? l.data_no_caixa : (vencimento ?? maisDias(l.data, DIAS_DA_FATURA)), DIAS_DO_LOTE);
    const atrasado = v.hoje > lancar_ate;
    if (atrasado) {
      lado.falta_lancar.atrasadas++;
      lado.falta_lancar.valor_atrasado += l.valor_cents;
    }
    faltam.push({
      id: l.id,
      data: l.data_no_caixa,
      direcao: l.direcao,
      valor_cents: l.valor_cents,
      meio,
      fonte: l.fonte === "mercado_pago" ? "Mercado Pago" : "Pluggy",
      vencimento,
      lancar_ate,
      atrasado,
    });
  }
  faltam.sort((a, c) => Number(c.atrasado) - Number(a.atrasado) || a.data.localeCompare(c.data) || a.id.localeCompare(c.id));

  return {
    de: b.de,
    ate: b.ate,
    alfa_lancar_em: fimDoMes(b.mes),
    entradas: lados.entrada,
    saidas: lados.saida,
    faltam,
    onde,
    na_planilha: escritoNaPlanilha(v, b.mes, b.planilha_vai_ate),
  };
}
