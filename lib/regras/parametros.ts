import type { DataISO } from "./tipos";

/**
 * Todos os números de régua num lugar só, para o responsável do financeiro
 * poder discutir "por que 10 dias e não 7" sem caçar no código.
 */
export interface Parametros {
  /** Régua: limite SUPERIOR de atraso (dias) de cada etapa. */
  regua: {
    lembrete_antes_dias: number; // vence em até N dias → lembrete antes
    lembrete_1_ate: number;
    lembrete_2_ate: number;
    ligar_ate: number;
    negociar_ate: number;
    socio_ate: number;
  };
  /** Nunca cobrar a mesma pessoa duas vezes em menos de N dias (evita constrangimento). */
  intervalo_minimo_entre_contatos_dias: number;
  /** Abaixo deste valor esperado e acima deste atraso, sugerir parar e avaliar baixa. */
  parar: { esperado_abaixo_centavos: number; atraso_acima_dias: number; atraso_maximo_dias: number };
  /** Faixas de pontuação. */
  prioridade: { alta_a_partir: number; media_a_partir: number };
  /** Inadimplência: janela e limites (%). */
  inadimplencia: { janela_dias: number; atencao_acima: number; ruim_acima: number };
  /** Prazo médio de recebimento (dias após o vencimento). */
  prazo_medio: { janela_dias: number; atencao_acima: number; ruim_acima: number };
  /** Despesa que subiu: % e valor mínimos para virar alerta. */
  despesa: { alta_percentual: number; alta_minima_centavos: number; meses_de_base: number };
  /** Rascunho parado há mais de N dias. */
  rascunho_parado_dias: number;
  /** Contrato assinado há mais de N dias sem a entrada. */
  contrato_sem_entrada_dias: number;
  /** Ticket por área: janela e queda mínima para alertar. */
  ticket: { janela_dias: number; queda_percentual: number; minimo_contratos: number };
  /** Fonte sem dado novo há mais de N dias (quando a fonte não diz o seu). */
  fonte_dias_sem_dado: number;
  feriados: ReadonlySet<DataISO>;
}

/** Feriados nacionais + locais de 2026 e 2027 (dias em que não se cobra ninguém). */
export const FERIADOS_PADRAO: ReadonlySet<DataISO> = new Set([
  // 2026
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-04-03", "2026-04-21", "2026-05-01",
  "2026-06-04", "2026-08-16", "2026-09-07", "2026-10-12", "2026-10-19", "2026-11-02",
  "2026-11-15", "2026-11-20", "2026-12-25",
  // 2027
  "2027-01-01", "2027-02-08", "2027-02-09", "2027-03-26", "2027-04-21", "2027-05-01",
  "2027-05-27", "2027-08-16", "2027-09-07", "2027-10-12", "2027-10-19", "2027-11-02",
  "2027-11-15", "2027-11-20", "2027-12-25",
]);

export const PARAMETROS_PADRAO: Parametros = {
  regua: {
    lembrete_antes_dias: 3,
    lembrete_1_ate: 3,
    lembrete_2_ate: 10,
    ligar_ate: 20,
    negociar_ate: 45,
    socio_ate: 90,
  },
  intervalo_minimo_entre_contatos_dias: 3,
  parar: { esperado_abaixo_centavos: 10_000, atraso_acima_dias: 180, atraso_maximo_dias: 730 },
  prioridade: { alta_a_partir: 2_000, media_a_partir: 400 },
  inadimplencia: { janela_dias: 90, atencao_acima: 5, ruim_acima: 10 },
  prazo_medio: { janela_dias: 90, atencao_acima: 3, ruim_acima: 10 },
  despesa: { alta_percentual: 25, alta_minima_centavos: 30_000, meses_de_base: 3 },
  rascunho_parado_dias: 3,
  contrato_sem_entrada_dias: 3,
  ticket: { janela_dias: 90, queda_percentual: 20, minimo_contratos: 3 },
  fonte_dias_sem_dado: 3,
  feriados: FERIADOS_PADRAO,
};

export function comParametros(p?: Partial<Parametros>): Parametros {
  return { ...PARAMETROS_PADRAO, ...(p ?? {}) };
}
