import { noPeriodo, type Periodo } from "./contas";
import { FONTE } from "./rotulos";
import type { FonteDaLinha, MotivoFora, Visao } from "./tipos";

export interface CoberturaDaFonte {
  fonte: FonteDaLinha;
  /** No período da tela. */
  linhas: number;
  /** De quando a quando a fonte tem dado neste retrato (o retrato todo). */
  de: string;
  ate: string;
  na_soma: number;
  nao_conferidas: number;
  /** No período: as linhas fora da soma, por motivo (painel × faturamento, 18/11/2026: "0 na soma" sem dizer por quê). */
  fora_por_motivo: Partial<Record<MotivoFora, number>>;
}

/**
 * O que o extrato deste retrato tem de cada fonte: de quando a quando (o retrato todo) e, no período da tela,
 * quantas linhas, quantas na soma, por que as outras estão fora e quantas sem conferir.
 */
export function coberturaDoExtrato(v: Visao, p: Periodo): CoberturaDaFonte[] {
  const m = new Map<FonteDaLinha, CoberturaDaFonte>();
  for (const l of v.extrato) {
    const c = m.get(l.fonte) ?? { fonte: l.fonte, linhas: 0, de: l.data_no_caixa, ate: l.data_no_caixa, na_soma: 0, nao_conferidas: 0, fora_por_motivo: {} };
    if (l.data_no_caixa < c.de) c.de = l.data_no_caixa;
    if (l.data_no_caixa > c.ate) c.ate = l.data_no_caixa;
    m.set(l.fonte, c);
    if (!noPeriodo(l, p)) continue;
    c.linhas++;
    if (l.na_soma) c.na_soma++;
    else if (l.motivo_fora) c.fora_por_motivo[l.motivo_fora] = (c.fora_por_motivo[l.motivo_fora] ?? 0) + 1;
    if (l.conferencia.situacao === "nao_conferido") c.nao_conferidas++;
  }
  return (Object.keys(FONTE) as FonteDaLinha[]).filter((f) => m.has(f)).map((f) => m.get(f)!);
}
