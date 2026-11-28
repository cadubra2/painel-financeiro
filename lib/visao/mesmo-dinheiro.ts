import type { Data, LinhaDoExtrato } from "./tipos";

/**
 * O pagamento que atravessa a virada do Pluggy para o Mercado Pago (27/10/2026). Antes de `mercado_pago_desde`
 * a entrada vale pelo Pluggy; dali em diante, pelo Mercado Pago. O coletor vira pelo dia no caixa, e o boleto pago
 * antes da virada e liberado depois entrava pelas duas fontes. Caso real: R$ 1.500 em espécie depositados no Mercado
 * Pago em 05/10 (o depósito é um boleto) — "Depósito" no Pluggy às 00:03:35, "Pagamento recebido · boleto" no Mercado
 * Pago às 00:03:33, liberado em 19/10.
 *
 * Só aqui o painel tira uma linha da soma: o coletor marcou a possível dobra, o Pluggy está antes da virada, o Mercado
 * Pago foi pago antes e caiu no caixa depois dela, mesmo valor, mesma direção e a hora a até 2 minutos. Sai o Mercado
 * Pago, com o motivo "mesmo_dinheiro_na_outra_fonte". Fora disso a possível dobra segue marcada e na soma.
 */
export const MESMA_HORA_MS = 2 * 60 * 1000;

function mesmaHora(a: LinhaDoExtrato, b: LinhaDoExtrato): boolean {
  if (!a.ocorrido_em || !b.ocorrido_em) return false;
  return Math.abs(Date.parse(a.ocorrido_em) - Date.parse(b.ocorrido_em)) <= MESMA_HORA_MS;
}

export function contarUmaVez(extrato: LinhaDoExtrato[], virada: Data | null): LinhaDoExtrato[] {
  if (!virada) return extrato;
  const porId = new Map(extrato.map((l) => [l.id, l] as const));
  const sai = new Map<string, string>(); // Mercado Pago → Pluggy

  for (const mp of extrato) {
    if (mp.fonte !== "mercado_pago" || mp.direcao !== "entrada" || !mp.na_soma) continue;
    if (!(mp.data < virada && mp.data_no_caixa >= virada)) continue;
    const pluggy = mp.possivel_dobra_com
      .map((id) => porId.get(id))
      .find(
        (p) =>
          !!p &&
          p.fonte === "pluggy_conta" &&
          p.direcao === "entrada" &&
          p.na_soma &&
          p.data_no_caixa < virada &&
          p.valor_cents === mp.valor_cents &&
          ![...sai.values()].includes(p.id) &&
          mesmaHora(mp, p),
      );
    if (pluggy) sai.set(mp.id, pluggy.id);
  }
  if (sai.size === 0) return extrato;

  const par = new Map([...sai, ...[...sai].map(([a, b]) => [b, a] as const)]);
  return extrato.map((l) => {
    const outro = par.get(l.id);
    if (!outro) return l;
    const semOPar = l.possivel_dobra_com.filter((id) => id !== outro);
    if (!sai.has(l.id)) return { ...l, possivel_dobra_com: semOPar };
    return { ...l, na_soma: false, motivo_fora: "mesmo_dinheiro_na_outra_fonte", possivel_dobra_com: semOPar };
  });
}
