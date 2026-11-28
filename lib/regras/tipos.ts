/**
 * Tipos das regras do Painel do Financeiro.
 *
 * As regras NÃO leem o retrato bruto: leem esta ENTRADA normalizada. Quem
 * traduz o retrato (retrato.schema.json do Dados) para esta entrada é
 * `deRetrato()` em `de-retrato.ts` — é o ÚNICO arquivo que muda quando o
 * contrato do retrato muda.
 *
 * Convenções:
 * - dinheiro SEMPRE em centavos inteiros (`_centavos`), BRL;
 * - data do calendário em 'AAAA-MM-DD' (dia no fuso do escritório, UTC-3);
 * - instante em ISO-8601 com fuso ('2026-10-15T20:00:00-03:00' ou 'Z');
 * - nada de CPF/CNPJ, endereço, telefone inteiro, conversa ou comprovante (LGPD).
 */

export type Centavos = number;
/** 'AAAA-MM-DD' */
export type DataISO = string;
/** ISO-8601 com fuso */
export type InstanteISO = string;

export type OrigemDoRecebivel =
  | "contrato" // parcela/valor de contrato assinado (ZapSign)
  | "honorario" // honorário (êxito, mensal, avulso)
  | "parcela_planilha" // parcela lançada na planilha oficial
  | "consulta" // consulta realizada e não paga
  | "outro";

/** Um valor que alguém deve (ou devia) ao escritório. */
export interface Recebivel {
  id: string;
  cliente_id: string;
  cliente_nome: string;
  /** No máximo os 4 últimos dígitos, para achar a pessoa. */
  telefone_final?: string | null;
  origem: OrigemDoRecebivel;
  /** Área do direito (Previdenciário, Trabalhista, ...). */
  area?: string | null;
  descricao?: string | null;
  /** Valor ORIGINAL do recebível. */
  valor_centavos: Centavos;
  /** Quanto já entrou dele (0 se nada). Em aberto = valor − pago. */
  pago_centavos?: Centavos;
  /** Data em que foi quitado (só quando quitado). Usada no prazo médio. */
  pago_em?: DataISO | null;
  /** Quando nasceu (assinatura do contrato, data da consulta). */
  emitido_em?: DataISO | null;
  vencimento: DataISO | null;
  parcela_numero?: number | null;
  parcela_total?: number | null;
  /** Há contrato assinado por trás (pesa a favor de receber). */
  tem_contrato_assinado?: boolean;
  /** Caso ainda em andamento: a conversa de cobrança passa pelo advogado do caso. */
  caso_em_andamento?: boolean;
  /** Último contato de COBRANÇA feito por alguém do escritório. */
  ultimo_contato_cobranca?: DataISO | null;
  /** Quantos contatos de cobrança já houve (undefined = não sabemos). */
  contatos_de_cobranca?: number | null;
  /** O cliente prometeu pagar até esta data. */
  promessa_de_pagamento?: DataISO | null;
  /** Já existe acordo/renegociação em andamento. */
  em_acordo?: boolean;
  /** Cancelado/perdoado: sai de tudo. */
  cancelado?: boolean;
  /**
   * Quão certo é que a dívida EXISTE. 'certo' = registrada (planilha com vencimento e sem recebimento);
   * 'provavel'/'palpite' = cruzamento (contrato/consulta sem pagamento ligado). Só 'certo' entra na régua;
   * o resto vira "conferir antes de cobrar". undefined = 'certo'.
   */
  confianca?: Confianca;
  /** O vencimento foi estimado (referência + prazo), não registrado. */
  vencimento_estimado?: boolean;
  /** O valor foi estimado (ex.: consulta sem valor → valor de referência). */
  valor_estimado?: boolean;
  /** O valor é desconhecido (contrato sem preço): não entra na fila, vira alerta de cadastro. */
  valor_desconhecido?: boolean;
  /** Contrato assinado/ganho e NENHUMA entrada ligada ao cliente. */
  sem_entrada?: boolean;
  /** O cliente já pagou alguma coisa ao escritório (histórico a favor). */
  cliente_ja_pagou?: boolean;
  /** Advogado responsável pelo caso (pessoa da equipe). */
  responsavel?: string | null;
  /** Página do contato no hub. */
  link_no_hub?: string | null;
  /** Frases curtas do porquê (vêm do retrato). */
  evidencias?: string[];
  /**
   * Dedução do Drive: "parcela" (1.3.0, parcela N de M paga e nenhum pagamento depois), "parcial" (1.4.0,
   * pagamento parcial "R$ A de B" sem o restante) ou "outra" (origem drive_* que o coletor criar depois).
   */
  deducao_do_drive?: DeducaoDoDrive | null;
}

export type DeducaoDoDrive = "parcela" | "parcial" | "outra";

export type Confianca = "certo" | "provavel" | "palpite";

/** Uma despesa com categoria (para "despesa que subiu"). Fonte da verdade: a planilha. */
export interface Despesa {
  id: string;
  /** Mês de competência (a data da compra/vencimento). */
  data: DataISO;
  valor_centavos: Centavos;
  categoria: string | null;
}

export interface AvisoAberto {
  tipo: string; // fin_*
  quantidade: number;
  mais_antigo_em: InstanteISO | null;
}

export type FonteDoMovimento = "pluggy" | "mercado_pago" | "planilha" | "hub";
export type EstadoDoMovimento = "confirmado" | "rascunho" | "pendente" | "descartado";

/** Um dinheiro que entrou ou saiu (ou um rascunho dele). */
export interface Movimento {
  id: string;
  /** Data do dinheiro (competência de caixa). */
  data: DataISO;
  tipo: "entrada" | "saida" | "transferencia";
  valor_centavos: Centavos; // sempre positivo
  fonte: FonteDoMovimento;
  estado: EstadoDoMovimento;
  categoria?: string | null;
  area?: string | null;
  descricao?: string | null;
  /** Quando o rascunho nasceu no hub (se diferente de `data`). */
  criado_em?: DataISO | null;
  /** O Dados já marcou este movimento como possível dobra de outro. */
  possivel_dobra_de?: string | null;
}

export interface Contrato {
  id: string;
  cliente_id: string;
  cliente_nome: string;
  telefone_final?: string | null;
  area?: string | null;
  assinado_em: DataISO;
  valor_total_centavos: Centavos;
  /** Entrada combinada no contrato (0/undefined = contrato sem entrada). */
  entrada_centavos?: Centavos | null;
  /** Quanto da entrada já entrou. undefined = não sabemos (não alerta). */
  entrada_recebida_centavos?: Centavos | null;
  cancelado?: boolean;
}

export interface Fonte {
  id: string; // 'pluggy' | 'mercado_pago' | 'planilha' | 'zapsign' | 'hub' | ...
  nome: string; // como aparece na tela
  /** Última vez que o coletor conseguiu ler a fonte. null = nunca. */
  ultima_leitura: InstanteISO | null;
  /** Data do lançamento mais recente que a fonte tem. */
  ultimo_dado?: DataISO | null;
  /** De quanto em quanto tempo a leitura deveria acontecer. */
  leitura_a_cada_horas?: number | null;
  /** Quantos dias sem dado novo já é estranho (planilha: 3; Pluggy: 2). */
  dias_sem_dado_para_alertar?: number | null;
  erro?: string | null;
  /** Situação já calculada pelo coletor (quando houver, vale mais que o cálculo daqui). */
  situacao?: "ok" | "atrasada" | "parada" | "falhou" | "nao_configurada" | "nao_existe" | null;
  observacao?: string | null;
}

export interface EntradaDasRegras {
  /** Hora em que o retrato foi montado. */
  gerado_em: InstanteISO;
  recebiveis: Recebivel[];
  movimentos: Movimento[];
  contratos: Contrato[];
  fontes: Fonte[];
  /** Quando presente, é a fonte de "despesa que subiu" (no lugar das saídas de `movimentos`). */
  despesas?: Despesa[];
  /** Avisos da Central do hub ainda abertos. */
  avisos?: AvisoAberto[];
}

// ---------------------------------------------------------------- saída

export type EtapaDaRegua =
  | "lembrete_antes" // vence em breve
  | "lembrete_1" // 1–3 dias
  | "lembrete_2" // 4–10 dias
  | "ligar" // 11–20 dias
  | "negociar" // 21–45 dias
  | "socio" // 46–90 dias
  | "decidir_juridico" // > 90 dias
  | "aguardar_promessa"
  | "acompanhar_acordo"
  | "conferir" // a dívida não é certa: conferir antes de falar com o cliente
  | "parar"; // custo de cobrar > valor esperado: avaliar baixa

export type QuemAge = "financeiro" | "advogado_do_caso" | "socio";
export type Canal = "whatsapp" | "ligacao" | "reuniao" | "carta" | "nenhum";

export interface Acao {
  etapa: EtapaDaRegua;
  /** Rótulo curto para o botão/etiqueta: "2º lembrete". */
  titulo: string;
  /** UMA frase do que fazer. */
  frase: string;
  quem: QuemAge;
  canal: Canal;
  /** Primeiro dia útil em que a ação pode ser feita (respeita o intervalo entre contatos). */
  quando: DataISO;
  /** "hoje", "amanhã", "a partir de 20/10". */
  quando_texto: string;
  /** Lembrete de ética (OAB/CDC) para a pessoa que vai cobrar. */
  cuidado: string;
}

export interface ItemDeCobranca {
  recebivel_id: string;
  origem: OrigemDoRecebivel;
  descricao: string | null;
  area: string | null;
  em_aberto_centavos: Centavos;
  vencimento: DataISO;
  /** > 0 vencido há N dias; ≤ 0 vence em |N| dias. */
  atraso_dias: number;
  confianca: Confianca;
  vencimento_estimado: boolean;
  valor_estimado: boolean;
  evidencias: string[];
  /** Dedução do Drive (a tela escolhe o selo e a frase pelo tipo); null = não veio do Drive. */
  deducao_do_drive: DeducaoDoDrive | null;
  /** Valor original e quanto já entrou (para "pago R$ X de R$ Y" no pagamento parcial). */
  valor_total_centavos: Centavos;
  pago_centavos: Centavos;
}

export type Prioridade = "alta" | "media" | "baixa";

export interface Cobranca {
  cliente_id: string;
  cliente_nome: string;
  telefone_final: string | null;
  total_em_aberto_centavos: Centavos;
  vencido_centavos: Centavos;
  a_vencer_centavos: Centavos;
  maior_atraso_dias: number;
  itens: ItemDeCobranca[];
  /** 0–1 */
  chance_de_receber: number;
  /** total em aberto × chance */
  esperado_centavos: Centavos;
  /** valor × atraso × chance (maior = cobrar primeiro) */
  pontuacao: number;
  prioridade: Prioridade;
  /** A MENOR confiança entre os itens que decidem a ação. */
  confianca: Confianca;
  responsavel: string | null;
  link_no_hub: string | null;
  acao: Acao;
}

export type Situacao = "bom" | "atencao" | "ruim" | "sem_dados";
export type Unidade = "centavos" | "percentual" | "dias" | "quantidade";

export interface Indicador {
  id: string;
  titulo: string;
  /** null = sem dados suficientes */
  valor: number | null;
  unidade: Unidade;
  valor_texto: string;
  situacao: Situacao;
  /** UMA frase do que fazer (ou do que significa, quando está bom). */
  frase: string;
  detalhe?: { rotulo: string; valor: number; valor_texto: string; quantidade?: number }[];
}

export type Gravidade = "critico" | "atencao" | "info";

export interface Alerta {
  /** Estável entre retratos (serve de chave na tela). */
  id: string;
  tipo:
    | "inadimplencia"
    | "atraso_longo"
    | "despesa_subiu"
    | "despesa_do_mes_passou"
    | "rascunhos_parados"
    | "possiveis_dobras"
    | "contrato_sem_entrada"
    | "recebivel_sem_vencimento"
    | "vence_esta_semana"
    | "ticket_caiu"
    | "fonte_parada"
    | "avisos_abertos"
    | "recebivel_sem_valor";
  gravidade: Gravidade;
  titulo: string;
  /** UMA frase do que fazer. */
  frase: string;
  valor_centavos?: Centavos;
  quantidade?: number;
  /** ids de recebíveis/movimentos/contratos/fontes envolvidos */
  refs: string[];
}

export interface OQueMelhorar {
  indicadores: Indicador[];
  alertas: Alerta[];
}

export interface Analise {
  hoje: DataISO;
  quem_cobrar: Cobranca[];
  o_que_melhorar: OQueMelhorar;
}
