import type { Data, Direcao } from "./tipos";

/**
 * A régua da conferência (16/10/2026): a Júlia confere NA PLANILHA, não no hub. Uma transação
 * do banco (Pluggy ou Mercado Pago) está conferida quando há uma linha da planilha (4. Entradas, 5. Saídas ou
 * 11. Obra) com o MESMO valor, na mesma direção e com data a até ±3 dias. Uma linha da planilha confere uma
 * transação só; quando duas disputam a mesma linha (ou uma tem duas linhas possíveis), fica o par mais perto.
 *
 * - Diferença de até R$ 0,05 ainda casa (arredondamento de parcela, conciliação de 16/10); o valor exato ganha.
 * - Compra no cartão: a planilha lança na data do VENCIMENTO da fatura, de 0 a 40 dias depois da compra.
 */
export const DIAS_DE_FOLGA = 3;
export const CENTAVOS_DE_FOLGA = 5;
export const DIAS_DA_FATURA = 40;

export interface TransacaoDoBanco {
  id: string;
  direcao: Direcao;
  valor_cents: number;
  /** Dia da transação e dia em que caiu no caixa (venda no cartão cai dias depois); vale o mais perto. */
  datas: Data[];
  /** Compra no cartão de crédito: a planilha pode estar no vencimento da fatura. */
  cartao?: boolean;
}

export interface LinhaDaPlanilha {
  id: string;
  linha: number | null;
  direcao: Direcao;
  valor_cents: number;
  data: Data;
}

const DIA_MS = 86_400_000;
/** b − a, em dias corridos. */
export const diasDe = (a: Data, b: Data) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DIA_MS);

/** id da transação → linha da planilha que a confere. Quem fica sem linha não está na planilha. */
export function casarComPlanilha(banco: TransacaoDoBanco[], planilha: LinhaDaPlanilha[]): Map<string, LinhaDaPlanilha> {
  const porDirecao = new Map<Direcao, LinhaDaPlanilha[]>();
  for (const p of planilha) porDirecao.set(p.direcao, [...(porDirecao.get(p.direcao) ?? []), p]);

  const pares: { t: TransacaoDoBanco; p: LinhaDaPlanilha; centavos: number; dias: number; dia: Data }[] = [];
  for (const t of banco) {
    for (const p of porDirecao.get(t.direcao) ?? []) {
      const centavos = Math.abs(t.valor_cents - p.valor_cents);
      if (centavos > CENTAVOS_DE_FOLGA) continue;
      const dias = Math.min(...t.datas.map((d) => Math.abs(diasDe(d, p.data))));
      const naFatura = !!t.cartao && t.datas.some((d) => diasDe(d, p.data) >= 0 && diasDe(d, p.data) <= DIAS_DA_FATURA);
      if (dias <= DIAS_DE_FOLGA || naFatura) pares.push({ t, p, centavos, dias, dia: t.datas[0] ?? "" });
    }
  }
  // Valor exato primeiro, depois o mais perto; no empate, a transação mais antiga e os ids, para dar sempre o mesmo resultado.
  pares.sort(
    (a, b) =>
      a.centavos - b.centavos || a.dias - b.dias || a.dia.localeCompare(b.dia) || a.t.id.localeCompare(b.t.id) || a.p.id.localeCompare(b.p.id),
  );

  const casou = new Map<string, LinhaDaPlanilha>();
  const usadas = new Set<string>();
  for (const { t, p } of pares) {
    if (casou.has(t.id) || usadas.has(p.id)) continue;
    casou.set(t.id, p);
    usadas.add(p.id);
  }
  return casou;
}
