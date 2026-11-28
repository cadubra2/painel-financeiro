import type { Tom } from "@/components/ui";
import { normalizar } from "./contas";
import type { FonteDaLinha, MotivoFora, ParDaLinha, SituacaoDaConferencia, SituacaoDaFonte } from "./tipos";

/** Palavras da tela. Um lugar só, para a mesma coisa ter o mesmo nome em todas as abas. */

export const FONTE: Record<FonteDaLinha, string> = {
  mercado_pago: "Mercado Pago",
  pluggy_conta: "Banco (Pluggy) · conta",
  pluggy_cartao: "Banco (Pluggy) · cartão",
  planilha_entradas: "Planilha · entradas",
  planilha_saidas: "Planilha · saídas",
  planilha_obra: "Planilha · obra",
  grupo_financeiro: "Grupo do Financeiro (WhatsApp)",
};

export const FONTE_CURTA: Record<FonteDaLinha, string> = {
  mercado_pago: "MP",
  pluggy_conta: "Pluggy",
  pluggy_cartao: "Pluggy cartão",
  planilha_entradas: "Planilha",
  planilha_saidas: "Planilha",
  planilha_obra: "Planilha obra",
  grupo_financeiro: "Grupo",
};

export const MOTIVO_FORA: Record<MotivoFora, string> = {
  transferencia_cartao: "pagamento da fatura do cartão (as compras já contaram)",
  entrada_pluggy_depois_do_corte: "entrada repetida pelo Pluggy (o Mercado Pago já conta)",
  mesmo_dinheiro_na_outra_fonte: "pago antes da virada para o Mercado Pago: o Pluggy já conta (mesmo valor, mesma hora)",
  descartado_na_conferencia: "descartada na conferência",
  removida_pelo_banco: "removida pelo banco",
  espelho_do_banco: "espelho: é a mesma linha do banco, que já conta",
  prevista: "prevista (data no futuro)",
  antes_do_inicio_no_banco: "antes do início do financeiro: vale a planilha",
  regra_de_data_1x: "contrato 1.x: desde o início do financeiro a soma é do banco",
};

export const CONFERENCIA: Record<SituacaoDaConferencia, { texto: string; tom: Tom }> = {
  conferido: { texto: "Conferido", tom: "bom" },
  nao_conferido: { texto: "Não conferido", tom: "atencao" },
  aguardando: { texto: "Aguardando a linha ALFA do mês", tom: "info" },
  descartado: { texto: "Descartado", tom: "neutro" },
};

export const PAR: Record<ParDaLinha, string> = {
  casou: "casou com a linha do outro lado",
  sem_par: "sem par na planilha (a Júlia ainda não lançou)",
  banco_nao_ligado: "banco que não chega ao painel (Banco do Brasil, Asaas, cartões dos sócios): só a planilha",
  antes_do_banco: "de antes do extrato do banco",
  nao_se_aplica: "não se aplica",
};

export const SITUACAO_DA_FONTE: Record<SituacaoDaFonte, { texto: string; tom: Tom; ordem: number }> = {
  falhou: { texto: "Falhou", tom: "ruim", ordem: 0 },
  parada: { texto: "Parada", tom: "ruim", ordem: 1 },
  atrasada: { texto: "Atrasada", tom: "atencao", ordem: 2 },
  nao_configurada: { texto: "Sem acesso", tom: "atencao", ordem: 3 },
  so_pela_planilha: { texto: "Só pela planilha", tom: "info", ordem: 4 },
  ok: { texto: "Em dia", tom: "bom", ordem: 5 },
  nao_existe: { texto: "Não existe", tom: "neutro", ordem: 6 },
};

export const PAPEL: Record<string, string> = {
  pagador: "Pagador",
  cliente: "Cliente",
  fornecedor: "Fornecedor",
  estabelecimento: "Estabelecimento",
};

export const COMO_LIGOU: Record<string, string> = {
  lancamento_com_contato: "pelo lançamento com contato no hub",
  documento_igual: "pelo documento igual",
  nome_exato_unico: "pelo nome exato (único)",
  par_na_planilha: "pela linha da planilha que casou",
  nome_da_planilha: "pelo nome escrito na planilha",
  nome_parecido: "pelo nome parecido — conferir",
};

export const STATUS_DO_CASO: Record<string, string> = { open: "em andamento", won: "ganho", lost: "perdido" };

export const STATUS_DO_LANCAMENTO: Record<string, string> = {
  rascunho: "rascunho",
  confirmado: "confirmado",
  descartado: "descartado",
};

export const ORIGEM_DO_RECEBIVEL: Record<string, string> = {
  planilha_vencimento_sem_recebimento: "Planilha: vencimento sem recebimento",
  parcela_informada: "Parcela informada",
  contrato_ganho_sem_entrada: "Caso ganho sem entrada",
  zapsign_assinado_sem_entrada: "Contrato assinado sem entrada",
  consulta_paga_sem_entrada: "Consulta paga sem entrada",
  drive_parcela_n_de_m: "Drive: próxima parcela",
  drive_pagamento_parcial: "Drive: restante de pagamento parcial",
};

export const CONFIANCA: Record<string, { texto: string; tom: Tom }> = {
  certo: { texto: "Registrado", tom: "info" },
  provavel: { texto: "Provável", tom: "atencao" },
  palpite: { texto: "Palpite", tom: "neutro" },
};

/** O Banco do Brasil não está no Pluggy: as saídas dele só existem para o painel depois de lançadas na planilha. */
export const AVISO_SAIDAS_DO_BB =
  "Saídas do Banco do Brasil só aparecem aqui depois que a Júlia lança na planilha: o BB não está ligado ao Pluggy.";

/**
 * Informação da gestão (16/10/2026): o escritório NÃO usa mais o Banco do Brasil desde outubro de 2026. O banco do
 * escritório passa a ser o Mercado Pago; linha da planilha marcada como BB dali em diante é para conferir.
 */
export const BB_NAO_USADO_DESDE = "2026-10-01";

/** O aviso do BB só vale para o que começa antes de outubro de 2026. */
export function avisoDoBB(de: string): string | null {
  return de < BB_NAO_USADO_DESDE ? AVISO_SAIDAS_DO_BB : null;
}

export function ehBancoDoBrasil(banco: string | null): boolean {
  const n = banco ? normalizar(banco).trim() : "";
  return n.includes("banco do brasil") || /^bb\b/.test(n);
}
