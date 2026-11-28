/**
 * Tipo do retrato que o coletor da VPS envia — espelho de
 * exemplo/retrato.schema.json (contrato 1.6.0, do terminal Dados).
 * Dinheiro em centavos inteiros; datas 'AAAA-MM-DD' no fuso do escritório;
 * instantes ISO-8601 UTC.
 */

export type Data = string;
export type Instante = string;

export type SituacaoDaFonte = "ok" | "atrasada" | "parada" | "falhou" | "nao_configurada" | "nao_existe";

export interface FonteDoRetrato {
  id: string;
  nome: string;
  situacao: SituacaoDaFonte;
  ultima_leitura_em: Instante | null;
  ultimo_dado_em: Instante | Data | null;
  esperado_a_cada_horas: number | null;
  registros: number | null;
  observacao: string | null;
}

export interface LancamentoLigado {
  status: "rascunho" | "confirmado" | "descartado";
  tipo: "receita" | "despesa" | null;
  criado_em: Instante;
  revisado_em: Instante | null;
  tem_comprovante: boolean;
  captacao: string | null;
  tem_caso: boolean;
}

export interface MovimentoDoRetrato {
  id: string;
  fonte: "pluggy" | "mercado_pago";
  conta: "conta_corrente" | "cartao_credito" | "outra";
  data: Data;
  data_no_caixa: Data;
  direcao: "entrada" | "saida";
  valor_cents: number;
  situacao: "pendente" | "lancada";
  natureza: "movimento" | "transferencia_cartao";
  no_caixa: boolean;
  motivo_fora_do_caixa:
    | null
    | "transferencia_cartao"
    | "entrada_pluggy_depois_do_corte"
    | "descartado_na_conferencia"
    | "removida_pelo_banco";
  operacao: "pix" | "boleto" | "cartao" | "transferencia" | "tarifa" | "rendimento" | "liberacao_mp" | "outro";
  pagador: null | {
    nome: string | null;
    cliente_id: string | null;
    como_ligou: null | "lancamento_com_contato" | "documento_igual" | "nome_exato_unico";
  };
  estabelecimento: string | null;
  lancamento: LancamentoLigado | null;
  possivel_dobra_com: string[];
}

export interface LinhaDeEntrada {
  id: string;
  linha: number;
  vencimento: Data | null;
  recebimento: Data | null;
  plano: string | null;
  conta: string | null;
  area: string | null;
  captacao: string | null;
  meio: string | null;
  cliente: string | null;
  cliente_id: string | null;
  banco: string | null;
  produto: string | null;
  valor_cents: number;
}

export interface LinhaDeSaida {
  id: string;
  linha: number | null;
  vencimento: Data | null;
  pagamento: Data | null;
  tipo_documento: string | null;
  plano: string | null;
  conta: string | null;
  tipo: "Fixo" | "Variável" | null;
  banco: string | null;
  operacional: boolean | null;
  valor_cents: number;
  agregada: boolean;
}

export interface LinhaDaObra {
  id: string;
  linha: number;
  compra: Data | null;
  pagamento: Data | null;
  forma: string | null;
  grupo: string | null;
  banco: string | null;
  valor_cents: number;
}

export interface ResumoMensal {
  mes: string;
  entradas_cents: number;
  despesas_cents: number;
  investimento_expansao_cents: number;
  demais_despesas_cents: number;
}

export interface CasoDoCliente {
  id: string;
  area: string | null;
  status: "open" | "won" | "lost";
  valor_do_contrato_cents: number | null;
  ganho_em: Instante | null;
  consulta: "paga" | "gratis" | "sem" | null;
  consulta_paga_em: Instante | null;
  responsavel: string | null;
  captacao: string | null;
}

export interface ClienteDoRetrato {
  id: string;
  nome: string;
  telefone_final: string | null;
  casos: CasoDoCliente[];
  recebido_na_janela_cents: number;
  ultimo_pagamento_em: Data | null;
  link_no_hub: string | null;
}

export type OrigemDoRecebivel =
  | "planilha_vencimento_sem_recebimento"
  | "contrato_ganho_sem_entrada"
  | "zapsign_assinado_sem_entrada"
  | "consulta_paga_sem_entrada"
  | "parcela_informada"
  /** 1.3.0: dedução do Drive (parcela N de M paga, a próxima sem pagamento depois). */
  | "drive_parcela_n_de_m"
  /** 1.4.0: restante de pagamento parcial "R$ A de B" deduzido do Drive. */
  | "drive_pagamento_parcial"
  /** Encaixe genérico: outra dedução do Drive que o coletor criar. */
  | `drive_${string}`;

export interface RecebivelDoRetrato {
  id: string;
  cliente_id: string;
  caso_id: string | null;
  origem: OrigemDoRecebivel;
  /** 1.1.0: registrado (escrito numa fonte, confiança "certo") | deducao (cruzamento, "provavel"/"palpite"). */
  tipo_de_informacao: "registrado" | "deducao";
  rotulo: string;
  valor_cents: number | null;
  ja_recebido_cents: number;
  vencimento: Data | null;
  referencia_em: Data;
  confianca: "certo" | "provavel" | "palpite";
  evidencias: string[];
  /**
   * 1.6.0, opcional: ficha de cobrança do item (advogado, área, link do caso, último contato, final do telefone…).
   * Ausente = o coletor não manda; null = não conseguiu. Desde 16/10/2026 o painel não mostra a ficha (a aba
   * "Quem cobrar" saiu), mas segue ACEITANDO o campo, de qualquer forma: ficha nunca recusa o retrato inteiro.
   */
  ficha?: unknown;
}

export interface Lacuna {
  codigo: string;
  gravidade: "info" | "atencao" | "grave";
  texto: string;
  o_que_fazer?: string | null;
}

/** 1.2.0 — saúde do item do Pluggy, lida pelo coletor. Quem decide precisa_reconectar é o coletor. */
export interface ConexaoDoBanco {
  provedor: "pluggy";
  conector: string | null;
  lida_em: Instante | null;
  falha_na_leitura: string | null;
  status: string | null;
  execution_status: string | null;
  erro_codigo: string | null;
  ultima_atualizacao_em: Instante | null;
  proxima_sincronizacao_em: Instante | null;
  consentimento_expira_em: Instante | null;
  precisa_reconectar: boolean;
  motivos: string[];
  o_que_fazer: string | null;
}

export interface Retrato {
  /**
   * 1.5.0, opcional: entradas e a receber SOMADOS por captação, advogado e origem (sem nome de cliente).
   * Ausente = o coletor ainda não manda; null = não conseguiu montar. A forma é conferida à parte, em
   * lib/por-captacao.ts — forma errada ali não recusa o retrato inteiro.
   */
  por_captacao_e_advogado?: unknown;
  /** 1.2.0, opcional: ausente ou null = não lida / extrato não configurado. */
  conexao_do_banco?: ConexaoDoBanco | null;
  versao_do_contrato: string;
  gerado_em: Instante;
  fuso: string;
  parametros: {
    inicio_do_financeiro: Data;
    mercado_pago_desde: Data | null;
    janela_de: Data;
    janela_ate: Data;
    modo_do_grupo: "conciliacao" | "lancamento" | "desconhecido";
  };
  fontes: FonteDoRetrato[];
  movimentos: MovimentoDoRetrato[];
  planilha: {
    lida_em: Instante | null;
    entradas: LinhaDeEntrada[];
    saidas: LinhaDeSaida[];
    obra: LinhaDaObra[];
    resumo_mensal: ResumoMensal[];
  };
  lancamentos: {
    por_status: { rascunho: number; confirmado: number; descartado: number };
    rascunhos_por_idade: { ate_3_dias: number; de_3_a_7_dias: number; mais_de_7_dias: number };
    rascunho_mais_antigo_em: Instante | null;
    confirmados_ultimos_30d: number;
    escondidos_antes_do_inicio: number;
  };
  avisos_abertos: { tipo: string; quantidade: number; mais_antigo_em: Instante | null }[];
  clientes: ClienteDoRetrato[];
  a_receber: RecebivelDoRetrato[];
  lacunas: Lacuna[];
}
