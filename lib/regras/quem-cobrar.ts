/**
 * "Quem cobrar" — a fila de cobrança, um cartão por CLIENTE (uma ligação resolve
 * todas as parcelas dele), ordenada por valor × atraso × chance de receber.
 */
import { dataNoFuso, dataValida, diasEntre } from "./datas";
import { emAberto } from "./dinheiro";
import { PARAMETROS_PADRAO, type Parametros } from "./parametros";
import { comoAgir, type SituacaoDaCobranca } from "./regua";
import type { Cobranca, Confianca, DataISO, EntradaDasRegras, ItemDeCobranca, Prioridade, Recebivel } from "./tipos";

/**
 * Chance de receber (0–1). Base pela idade da dívida (quanto mais velha, menor —
 * curva usual de recuperação de crédito de serviços), ajustada pelo que pesa a favor.
 */
export function chanceDeReceber(f: {
  maior_atraso_dias: number;
  tem_contrato_assinado: boolean;
  ja_pagou_antes: boolean;
  promessa_ativa: boolean;
  em_acordo: boolean;
}): number {
  const a = f.maior_atraso_dias;
  let c =
    a <= 0 ? 0.95 : a <= 30 ? 0.9 : a <= 60 ? 0.75 : a <= 90 ? 0.6 : a <= 180 ? 0.4 : a <= 365 ? 0.2 : 0.1;
  if (f.tem_contrato_assinado) c += 0.05;
  else c -= 0.05;
  if (f.ja_pagou_antes) c += 0.05;
  if (f.promessa_ativa) c += 0.05;
  if (f.em_acordo) c += 0.05;
  return Math.round(Math.min(0.97, Math.max(0.05, c)) * 100) / 100;
}

/**
 * Pontuação = valor (R$) × peso do atraso × chance.
 * Peso do atraso: 0,5 para o que ainda vai vencer; de 1 a 4 conforme o atraso cresce até 90 dias
 * (depois disso quem segura a pontuação é a chance, que cai).
 */
export function pontuacao(valorCentavos: number, maiorAtrasoDias: number, chance: number): number {
  const peso = maiorAtrasoDias <= 0 ? 0.5 : 1 + Math.min(maiorAtrasoDias, 90) / 30;
  return Math.round((valorCentavos / 100) * peso * chance);
}

/** Chance de a dívida EXISTIR, por confiança do coletor. */
export const PESO_DA_CONFIANCA: Record<Confianca, number> = { certo: 1, provavel: 0.6, palpite: 0.3 };

export function prioridadeDe(pont: number, p: Parametros = PARAMETROS_PADRAO): Prioridade {
  if (pont >= p.prioridade.alta_a_partir) return "alta";
  if (pont >= p.prioridade.media_a_partir) return "media";
  return "baixa";
}

function maxData(a: DataISO | null, b: DataISO | null | undefined): DataISO | null {
  if (!b || !dataValida(b)) return a;
  if (!a) return b;
  return b > a ? b : a;
}

export interface OpcoesDasRegras {
  /** Dia de referência. Padrão: o dia no fuso do escritório de `gerado_em`. */
  hoje?: DataISO;
  parametros?: Parametros;
}

export function hojeDe(entrada: Pick<EntradaDasRegras, "gerado_em">, op?: OpcoesDasRegras): DataISO {
  return op?.hoje ?? dataNoFuso(entrada.gerado_em);
}

/** Recebível que ainda conta para cobrança (em aberto, não cancelado, com vencimento). */
export function cobravel(r: Recebivel): boolean {
  return !r.cancelado && !r.valor_desconhecido && emAberto(r.valor_centavos, r.pago_centavos) > 0 && dataValida(r.vencimento);
}

export function quemCobrar(entrada: EntradaDasRegras, op?: OpcoesDasRegras): Cobranca[] {
  const p = op?.parametros ?? PARAMETROS_PADRAO;
  const hoje = hojeDe(entrada, op);

  // Quem já pagou alguma coisa ao escritório (histórico a favor).
  const pagadores = new Set(
    entrada.recebiveis.filter((r) => !r.cancelado && (r.pago_centavos ?? 0) > 0).map((r) => r.cliente_id),
  );

  const porCliente = new Map<string, Recebivel[]>();
  for (const r of entrada.recebiveis) {
    if (!cobravel(r)) continue;
    const lista = porCliente.get(r.cliente_id) ?? [];
    lista.push(r);
    porCliente.set(r.cliente_id, lista);
  }

  const fila: Cobranca[] = [];
  for (const [clienteId, rs] of porCliente) {
    const itens: ItemDeCobranca[] = rs
      .map((r) => ({
        recebivel_id: r.id,
        origem: r.origem,
        descricao: r.descricao ?? null,
        area: r.area ?? null,
        em_aberto_centavos: emAberto(r.valor_centavos, r.pago_centavos),
        vencimento: r.vencimento as DataISO,
        atraso_dias: diasEntre(r.vencimento as DataISO, hoje),
        confianca: r.confianca ?? "certo",
        vencimento_estimado: r.vencimento_estimado === true,
        valor_estimado: r.valor_estimado === true,
        evidencias: (r.evidencias ?? []).slice(0, 5),
        deducao_do_drive: r.deducao_do_drive ?? null,
        valor_total_centavos: r.valor_centavos,
        pago_centavos: r.pago_centavos ?? 0,
      }))
      .sort((a, b) => b.atraso_dias - a.atraso_dias || a.recebivel_id.localeCompare(b.recebivel_id));

    const naJanela = (i: ItemDeCobranca) => i.atraso_dias > 0 || -i.atraso_dias <= p.regua.lembrete_antes_dias;
    // Só entra na fila quem tem algo vencido OU vencendo dentro da janela do lembrete.
    if (!itens.some(naJanela)) continue;

    // Quem decide a ação: as dívidas CERTAS. Se nenhuma certa está na janela, a ação é conferir.
    const certos = itens.filter((i) => i.confianca === "certo" && naJanela(i));
    const decisivos = certos.length > 0 ? certos : itens.filter(naJanela);
    const conferir: "provavel" | "palpite" | null =
      certos.length > 0 ? null : decisivos.some((i) => i.confianca === "provavel") ? "provavel" : "palpite";
    const confianca: Confianca = conferir ?? "certo";

    const total = itens.reduce((s, i) => s + i.em_aberto_centavos, 0);
    const vencido = itens.filter((i) => i.atraso_dias > 0).reduce((s, i) => s + i.em_aberto_centavos, 0);
    const maior = itens[0]!.atraso_dias;
    const maiorDecisivo = decisivos[0]!.atraso_dias;
    const vencidoDecisivo = decisivos.filter((i) => i.atraso_dias > 0).reduce((s, i) => s + i.em_aberto_centavos, 0);
    const totalDecisivo = decisivos.reduce((s, i) => s + i.em_aberto_centavos, 0);

    let ultimoContato: DataISO | null = null;
    let promessa: DataISO | null = null;
    let contatos: number | null = null;
    for (const r of rs) {
      ultimoContato = maxData(ultimoContato, r.ultimo_contato_cobranca);
      promessa = maxData(promessa, r.promessa_de_pagamento);
      if (typeof r.contatos_de_cobranca === "number") contatos = Math.max(contatos ?? 0, r.contatos_de_cobranca);
    }
    const emAcordo = rs.some((r) => r.em_acordo);
    const promessaAtiva = promessa !== null && promessa >= hoje;

    const chance = chanceDeReceber({
      maior_atraso_dias: maior,
      tem_contrato_assinado: rs.some((r) => r.tem_contrato_assinado || r.origem === "contrato"),
      ja_pagou_antes: pagadores.has(clienteId) || rs.some((r) => r.cliente_ja_pagou),
      promessa_ativa: promessaAtiva,
      em_acordo: emAcordo,
    });
    // Valor esperado = em aberto × chance de receber × chance de a dívida existir.
    const peso = PESO_DA_CONFIANCA[confianca];
    const esperado = Math.round(total * chance * peso);
    // Para pontuar, pesa o vencido; o que só vai vencer pesa pela metade (via peso 0,5).
    const base = vencido > 0 ? vencido : total;
    const pont = Math.round(pontuacao(base, maior, chance) * peso);

    const situacao: SituacaoDaCobranca = {
      maior_atraso_dias: maiorDecisivo,
      total_em_aberto_centavos: totalDecisivo,
      vencido_centavos: vencidoDecisivo,
      esperado_centavos: esperado,
      caso_em_andamento: rs.some((r) => r.caso_em_andamento),
      ultimo_contato_cobranca: ultimoContato,
      contatos_de_cobranca: contatos,
      promessa_de_pagamento: promessa,
      em_acordo: emAcordo,
      conferir,
    };
    const acao = comoAgir(situacao, hoje, p);
    if (!acao) continue;

    const primeiro = rs[0]!;
    fila.push({
      cliente_id: clienteId,
      cliente_nome: primeiro.cliente_nome,
      telefone_final: rs.find((r) => r.telefone_final)?.telefone_final ?? null,
      total_em_aberto_centavos: total,
      vencido_centavos: vencido,
      a_vencer_centavos: total - vencido,
      maior_atraso_dias: maior,
      itens,
      chance_de_receber: chance,
      esperado_centavos: esperado,
      pontuacao: pont,
      // "parar" nunca é prioridade alta: não há o que fazer além de decidir a baixa.
      prioridade: acao.etapa === "parar" ? "baixa" : prioridadeDe(pont, p),
      confianca,
      responsavel: rs.find((r) => r.responsavel)?.responsavel ?? null,
      link_no_hub: rs.find((r) => r.link_no_hub)?.link_no_hub ?? null,
      acao,
    });
  }

  // "Parar" vai para o fim: não é cobrança, é decisão de baixa.
  const parado = (c: Cobranca) => (c.acao.etapa === "parar" ? 1 : 0);
  return fila.sort(
    (a, b) =>
      parado(a) - parado(b) ||
      b.pontuacao - a.pontuacao ||
      b.total_em_aberto_centavos - a.total_em_aberto_centavos ||
      a.cliente_id.localeCompare(b.cliente_id),
  );
}
