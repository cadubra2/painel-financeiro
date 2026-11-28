import { mesAnterior } from "@/lib/caixa";
import type { LinhaDoExtrato, OrigemDaTaxa, Visao } from "./tipos";

/**
 * A TAXA DO MERCADO PAGO (19/10): o Mercado Pago deposita o líquido (R$ 350 → R$ 332,57). A taxa de
 * cada recebimento aparece como despesa (bruto, taxa, líquido), somada no mês.
 *
 * Base: as ENTRADAS na soma do Caixa (mesmo dia do caixa) que são recebimento do Mercado Pago — as do Mercado Pago
 * direto e as "Liberação de dinheiro" do Pluggy. O "Entrou" do Caixa já é o líquido: a taxa NÃO é descontada de novo,
 * ela só fica visível.
 *
 * O que é MEDIDO: bruto e taxa que o hub gravou do próprio pagamento (valor da venda − líquido recebido) e o "sem
 * diferença" (o hub só grava quando o líquido difere do bruto). O que NÃO é medido: o pagamento pendente (sem líquido
 * ainda) e a liberação que chegou pelo Pluggy (só o líquido).
 * No 2.4.0 a origem vem do coletor (`taxa_de`); antes, o painel deduz pelos mesmos sinais.
 */

export interface RecebimentoDoMP {
  id: string;
  data: string;
  descricao: string;
  bruto_cents: number | null;
  taxa_cents: number | null;
  liquido_cents: number;
  origem: OrigemDaTaxa;
}

export interface TaxaDoMes {
  mes: string;
  recebimentos: RecebimentoDoMP[];
  /** Só os medidos (descricao_do_hub + sem_diferenca): bruto − taxa = líquido. */
  medidos: { n: number; com_taxa: number; bruto_cents: number; taxa_cents: number; liquido_cents: number };
  /** Pendentes e liberações do Pluggy: só o líquido, taxa desconhecida. */
  sem_medida: { n: number; liquido_cents: number; pendentes: number; so_o_liquido: number };
  /** taxa ÷ bruto dos medidos, em %; null sem bruto. */
  percentual: number | null;
  /** true = o coletor disse a origem (2.4.0); false = o painel deduziu. */
  origem_do_coletor: boolean;
}

/** É um recebimento do Mercado Pago? (o direto, ou a liberação que o Pluggy mostra). */
export function ehRecebimentoDoMP(l: LinhaDoExtrato): boolean {
  if (l.direcao !== "entrada" || l.natureza !== "movimento") return false;
  return l.fonte === "mercado_pago" || (l.fonte === "pluggy_conta" && l.operacao === "liberacao_mp");
}

export function origemDaTaxa(l: LinhaDoExtrato): OrigemDaTaxa {
  if (l.taxa_de) return l.taxa_de;
  if (l.fonte !== "mercado_pago") return "nao_medida";
  if (l.situacao === "pendente") return "pendente";
  if (l.bruto_cents === null || l.taxa_cents === null) return "nao_medida";
  return l.taxa_cents > 0 ? "descricao_do_hub" : "sem_diferenca";
}

export function taxaDoMes(v: Visao, mes: string = v.hoje.slice(0, 7)): TaxaDoMes {
  // Até hoje, como o Entrou: a assinatura paga no fim do mês passado e liberada amanhã ainda não caiu (27/10/2026).
  const linhas = v.extrato.filter((l) => l.na_soma && l.data_no_caixa.slice(0, 7) === mes && l.data_no_caixa <= v.hoje && ehRecebimentoDoMP(l));
  const recebimentos: RecebimentoDoMP[] = linhas
    .map((l) => {
      const origem = origemDaTaxa(l);
      const medido = origem === "descricao_do_hub" || origem === "sem_diferenca";
      return {
        id: l.id,
        data: l.data_no_caixa,
        descricao: l.descricao,
        // Sem medida, bruto e taxa ficam em branco (nunca um zero que pareça medido).
        bruto_cents: medido ? (l.bruto_cents ?? l.valor_cents) : null,
        taxa_cents: medido ? (l.taxa_cents ?? 0) : null,
        liquido_cents: l.valor_cents,
        origem,
      };
    })
    .sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
  const med = recebimentos.filter((r) => r.bruto_cents !== null);
  const sem = recebimentos.filter((r) => r.bruto_cents === null);
  const soma = (xs: RecebimentoDoMP[], f: (r: RecebimentoDoMP) => number) => xs.reduce((t, r) => t + f(r), 0);
  const medidos = {
    n: med.length,
    com_taxa: med.filter((r) => (r.taxa_cents ?? 0) > 0).length,
    bruto_cents: soma(med, (r) => r.bruto_cents ?? 0),
    taxa_cents: soma(med, (r) => r.taxa_cents ?? 0),
    liquido_cents: soma(med, (r) => r.liquido_cents),
  };
  return {
    mes,
    recebimentos,
    medidos,
    sem_medida: {
      n: sem.length,
      liquido_cents: soma(sem, (r) => r.liquido_cents),
      pendentes: sem.filter((r) => r.origem === "pendente").length,
      so_o_liquido: sem.filter((r) => r.origem === "nao_medida").length,
    },
    percentual: medidos.bruto_cents > 0 ? Math.round((medidos.taxa_cents / medidos.bruto_cents) * 1000) / 10 : null,
    origem_do_coletor: linhas.some((l) => !!l.taxa_de),
  };
}

/** O mês do retrato e o anterior (para comparar a taxa). */
export function taxaDoMesEAnterior(v: Visao): { atual: TaxaDoMes; anterior: TaxaDoMes } {
  const mes = v.hoje.slice(0, 7);
  return { atual: taxaDoMes(v, mes), anterior: taxaDoMes(v, mesAnterior(mes)) };
}
