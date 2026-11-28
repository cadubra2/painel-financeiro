import type { ConexaoDoBanco, Lacuna, LancamentoLigado, ResumoMensal } from "@/lib/retrato/tipos";

/**
 * A VISÃO: o que as telas leem. O retrato chega em 1.x (coletor v9 de hoje) ou em 2.0 (coletor v10);
 * cada versão tem o seu tradutor (de-1x.ts, de-2x.ts) e as telas nunca olham o retrato direto.
 * Assim a virada do coletor não quebra tela nenhuma, e voltar para o 1.x também não.
 *
 * Dinheiro em centavos inteiros e sempre positivo (o sentido vai em `direcao`).
 * Datas 'AAAA-MM-DD' no fuso do escritório; instantes ISO-8601.
 */

export type Data = string;
export type Instante = string;

export type FonteDaLinha =
  | "mercado_pago"
  | "pluggy_conta"
  | "pluggy_cartao"
  | "planilha_entradas"
  | "planilha_saidas"
  | "planilha_obra"
  /** 2.3.0: linha do grupo do WhatsApp do Financeiro (só no modo "só o grupo"). */
  | "grupo_financeiro";

/** 2.3.0: "grupo" = o retrato traz SÓ o grupo do Financeiro (FONTE_DO_PAINEL=grupo no coletor). */
export type ModoDoPainel = "completo" | "grupo";

export type LidoPor = "texto" | "ia" | "texto_e_ia" | "nenhum";
export type ConfiancaDoGrupo = "alta" | "media" | "baixa";

/** 2.3.0, só nas linhas do grupo: como a linha foi lida e quanto confiar nela (ENVIO-DO-RETRATO.md, seção 2.3.0). */
export interface LeituraDoGrupo {
  lido_por: LidoPor;
  confianca: ConfiancaDoGrupo;
  /** Texto e IA deram valores diferentes; vale o do texto. */
  valores_divergem: boolean;
  /** O valor saiu de um número da legenda sem "R$". */
  valor_sem_rs: boolean;
  tem_comprovante: boolean;
  /** A conciliação do hub já colou a mensagem num lançamento do banco. O valor do banco NÃO vem. */
  tambem_no_banco: boolean;
  comprovante: string | null;
  leitura_ia: string | null;
  /** "ALFA Agosto": competência escrita, não o dia do caixa. */
  mes_de_referencia: string | null;
  direcao_de: string | null;
  data_de: string | null;
  /** palpite_do_texto = o nome é um trecho com cara de nome: conferir. */
  pessoa_de: string | null;
  banco_de: string | null;
  banco_da_outra_ponta: string | null;
  caso_de: string | null;
  /** false = a poda do hub já apagou a mensagem; a linha vem do livro do grupo, na VPS. */
  no_hub: boolean | null;
}

export type Direcao = "entrada" | "saida";

/**
 * `aguardando` (só no painel): liberação de assinatura ALFA do cartão do Mercado Pago, que a Júlia lança numa linha
 * só ("ALFA Mercado Pago") no último dia do mês. Até lá ela não está "sem par": está esperando a linha do mês.
 */
export type SituacaoDaConferencia = "conferido" | "nao_conferido" | "aguardando" | "descartado";

/** Como o par com a planilha foi achado (regua-da-planilha.ts). */
export type ReguaDoPar = "um_a_um" | "cartao" | "alfa_do_mes";

/** Se a linha casou com a do outro lado (banco × planilha). No 1.x só "casou" ou null (casar-com-planilha.ts). */
export type ParDaLinha = "casou" | "sem_par" | "banco_nao_ligado" | "antes_do_banco" | "nao_se_aplica";

export type SituacaoDaFonte = "ok" | "atrasada" | "parada" | "falhou" | "nao_configurada" | "nao_existe" | "so_pela_planilha";

export interface FonteDaVisao {
  id: string;
  nome: string;
  situacao: SituacaoDaFonte;
  ultima_leitura_em: Instante | null;
  ultimo_dado_em: Instante | Data | null;
  /** 2.0: data do registro mais antigo que a fonte tem. */
  cobre_desde: Data | null;
  esperado_a_cada_horas: number | null;
  registros: number | null;
  /** 2.0: quantos registros desta fonte vieram neste retrato. */
  na_janela: number | null;
  observacao: string | null;
}

/**
 * Por que a linha está fora da soma. Os 7 primeiros são o enum do contrato 2.0; `regra_de_data_1x` só existe
 * no retrato 1.x: desde inicio_do_financeiro a soma vem do banco e a planilha fica de fora (sem casar linha a linha).
 */
export type MotivoFora =
  | "transferencia_cartao"
  | "entrada_pluggy_depois_do_corte"
  /** Do painel, não do coletor: o boleto que atravessa a virada Pluggy → Mercado Pago, já contado pelo Pluggy (mesmo-dinheiro.ts). */
  | "mesmo_dinheiro_na_outra_fonte"
  | "descartado_na_conferencia"
  | "removida_pelo_banco"
  | "espelho_do_banco"
  | "prevista"
  | "antes_do_inicio_no_banco"
  | "regra_de_data_1x";

export type TipoDeEntrada =
  | "consulta"
  | "contrato_inicial"
  | "parcela"
  | "exito"
  | "mensal"
  | "alfa"
  | "sucumbencia"
  | "parceria"
  | "financeira"
  | "outra";

export interface Categoria {
  plano: string | null;
  conta: string | null;
  tipo: string | null; // Fixo | Variável
  operacional: boolean | null;
  tipo_de_entrada: TipoDeEntrada | null;
  de_onde: string | null;
}

export interface Pessoa {
  papel: "pagador" | "cliente" | "fornecedor" | "estabelecimento";
  nome: string | null;
  cliente_id: string | null;
  como_ligou: string | null;
}

export interface CasoDaLinha {
  id: string | null;
  area: string | null;
  advogado: string | null;
  captacao: string | null;
  origem: string | null;
  status: string | null;
}

export interface Conferencia {
  situacao: SituacaoDaConferencia;
  por: string | null;
  em: Instante | null;
  par: ParDaLinha | null;
  linha_da_planilha: number | null;
  par_ids: string[];
  lancamento: LancamentoLigado | null;
  /** Só no banco, quando o painel acha o par (regua-da-planilha.ts). */
  regua?: ReguaDoPar | null;
  /** Banco − planilha, em centavos, no par achado. Até R$ 0,05 ainda casa (arredondamento). */
  diferenca_cents?: number;
}

/**
 * 2.1.0, só nas entradas: a quem a entrada é atribuída, pelas duas contas do relatório por sócio.
 * (a) `advogado` = o advogado responsável do caso ligado; (b) `quem_fechou` = quem fechou/trouxe o cliente
 * (1º nome, "Base de Clientes" ou null), e `quem_fechou_de` diz de onde isso veio.
 */
export interface Atribuicao {
  advogado: string | null;
  quem_fechou: string | null;
  quem_fechou_de: string | null;
  /** 2.2.0: o sócio do negócio no Moskit (3ª régua do faturamento por área). null = não veio. */
  socio_moskit: string | null;
  /** 2.6.0: como o coletor ligou a entrada que estava sem área (mesmo CPF/CNPJ de antes, nome parecido). null = de sempre. */
  ligada_por?: "mesmo_documento_antes" | "nome_parecido" | null;
}

export interface LinhaDoExtrato {
  id: string;
  fonte: FonteDaLinha;
  banco: string | null;
  conta: "conta_corrente" | "cartao_credito" | null;
  data: Data;
  data_no_caixa: Data;
  ocorrido_em: Instante | null;
  direcao: Direcao;
  valor_cents: number;
  bruto_cents: number | null;
  taxa_cents: number | null;
  situacao: string;
  natureza: "movimento" | "transferencia_cartao";
  operacao: string | null;
  descricao: string;
  categoria: Categoria | null;
  pessoa: Pessoa | null;
  caso: CasoDaLinha | null;
  conferencia: Conferencia;
  na_soma: boolean;
  motivo_fora: MotivoFora | null;
  possivel_dobra_com: string[];
  agregada: boolean;
  /** null = saída, ou retrato sem o campo (1.x, 2.0). */
  atribuicao: Atribuicao | null;
  /** 2.3.0: só nas linhas do grupo; null nas outras. */
  grupo: LeituraDoGrupo | null;
  /** 2.4.0: de onde vêm bruto/taxa (só entradas do Mercado Pago). Ausente/null = o retrato não diz. */
  taxa_de?: OrigemDaTaxa | null;
  /**
   * 2.5.0 (coletor v17) + a régua do painel (distribuicao.ts): a saída é DISTRIBUIÇÃO AOS SÓCIOS, não despesa. Fica fora
   * do "Saiu" e do resultado do mês e aparece à parte. Ausente/null = não é.
   */
  distribuicao?: ComoEhDistribuicao | null;
  /**
   * 2.7.0 (coletor v19): o instante em que o Mercado Pago LIBERA a venda (money_release_date, UTC), só nas entradas do
   * Mercado Pago. null = o hub não sabe (pendente, linha sem a data). Ausente = o retrato não traz (antes do 2.7.0).
   */
  liberado_em?: Instante | null;
}

/** Como a distribuição aos sócios foi reconhecida: documento do recebedor, nome do recebedor ou categoria da planilha. */
export type ComoEhDistribuicao = "documento" | "nome" | "categoria";

/**
 * 2.4.0. descricao_do_hub = medido (o hub gravou bruto e taxa do pagamento); sem_diferenca = líquido igual ao bruto;
 * pendente = ainda sem líquido; nao_medida = chegou pelo Pluggy só com o líquido.
 */
export type OrigemDaTaxa = "descricao_do_hub" | "sem_diferenca" | "pendente" | "nao_medida";

/** 2.4.0: o saldo da conta do Mercado Pago lido direto na API, na hora da rodada do coletor. */
export interface SaldoDoMercadoPago {
  lido_em: Instante | null;
  falha_na_leitura: string | null;
  disponivel_cents: number | null;
  a_liberar_cents: number | null;
  total_cents: number | null;
}

export interface ContaComSaldo {
  id: string;
  tipo: "conta_corrente" | "cartao_credito" | string;
  nome: string;
  saldo_cents: number;
  investido_cents: number | null;
  cartao: {
    fatura_aberta_cents: number | null;
    limite_total_cents: number | null;
    limite_disponivel_cents: number | null;
    vencimento: Data | null;
    pagamento_minimo_cents: number | null;
  } | null;
  atualizado_pelo_banco_em: Instante | null;
}

export interface Saldos {
  lido_em: Instante | null;
  falha_na_leitura: string | null;
  contas: ContaComSaldo[];
}

export interface ClienteRef {
  id: string | null;
  nome: string | null;
}

export interface ItemAReceber {
  id: string;
  cliente: ClienteRef;
  caso: CasoDaLinha | null;
  origem: string;
  tipo_de_informacao: "registrado" | "deducao";
  rotulo: string;
  valor_cents: number | null;
  ja_recebido_cents: number;
  vencimento: Data | null;
  referencia_em: Data;
  confianca: "certo" | "provavel" | "palpite";
  evidencias: string[];
}

export interface Contrato {
  id: string;
  tipo: string;
  situacao: string; // assinado | pendente | cancelado
  criado_em: Instante | null;
  assinado_em: Instante | null;
  cliente: ClienteRef;
  caso: CasoDaLinha | null;
  valor_do_contrato_cents: number | null;
  valor_de: string | null;
  recebido_desde_a_assinatura_cents: number | null;
  ultima_entrada_em: Data | null;
}

export interface Consulta {
  caso_id: string;
  cliente: ClienteRef;
  area: string | null;
  advogado: string | null;
  captacao: string | null;
  origem: string | null;
  caso_criado_em: Instante | null;
  consulta_paga_em: Instante | null;
  status_do_caso: string | null;
  pagamento: { transacao_id: string | null; valor_cents: number | null; data: Data | null; como_ligou: string | null } | null;
}

export interface ParcelaDoDrive {
  id: string;
  grupo_id: string | null;
  cliente: ClienteRef;
  tipo: string | null;
  forma: string;
  numero: number | null;
  de: number | null;
  valor_cents: number | null;
  total_cents: number | null;
  pago_em: Data | null;
  mes_da_pasta: string | null;
}

export interface ResumoDosLancamentos {
  por_status: { rascunho: number; confirmado: number; descartado: number };
  rascunhos_por_idade: { ate_3_dias: number; de_3_a_7_dias: number; mais_de_7_dias: number };
  rascunho_mais_antigo_em: Instante | null;
  confirmados_ultimos_30d: number | null;
  escondidos_antes_do_inicio: number | null;
}

export interface GrupoDoFinanceiro {
  mensagens: number | null;
  com_anexo: number | null;
  desde_o_inicio: number | null;
  com_anexo_desde_o_inicio: number | null;
  ultima_mensagem_em: Instante | null;
  lidos_por_ia: number | null;
  lancamentos_com_contato: number | null;
  lancamentos_com_caso: number | null;
  /** 2.3.0: parada = há comprovante na fila e nenhum lido em 24 h. null = o retrato não traz. */
  leitura_ia: "ok" | "lendo" | "parada" | null;
  falhou: number | null;
  pulada: number | null;
  pendentes: number | null;
  ultima_leitura_ia_em: Instante | null;
  linhas_com_valor: number | null;
  arquivos_sem_valor: number | null;
}

/** 2.3.0, só no modo "só o grupo" (`grupo_financeiro` na raiz do retrato). */
export interface GrupoFinanceiro {
  fontes_fora_do_modo: string[];
  livro: {
    ligado: boolean;
    desde: Data | null;
    mensagens: number;
    apagadas_no_hub: number;
    linhas: number;
    atualizado_em: Instante | null;
  };
  contagem: {
    linhas: number;
    entradas: number;
    saidas: number;
    sem_direcao: number;
    sem_valor: number;
    sem_comprovante: number;
    valores_divergem: number;
    tambem_no_banco: number;
    apagadas_no_hub: number;
    lido_por: Record<LidoPor, number>;
    confianca: Record<ConfiancaDoGrupo, number>;
  };
  /** O que NÃO entra nas somas: comprovante ainda sem valor, ou valor que não diz se é entrada ou saída. */
  fora_do_extrato: {
    id: string;
    data: Data;
    ocorrido_em: Instante | null;
    valor_cents: number | null;
    motivo: "sem_valor" | "direcao_desconhecida";
    grupo: LeituraDoGrupo;
  }[];
}

export interface Visao {
  versao: string;
  /** 1 = retrato do coletor v9 (sem saldo, sem casar linha a linha); 2 = contrato 2.0. */
  maior: 1 | 2;
  /** 2.3.0: "grupo" = só o grupo do Financeiro. Os retratos de antes são sempre "completo". */
  modo: ModoDoPainel;
  gerado_em: Instante;
  /** Dia de hoje no escritório, tirado do gerado_em. */
  hoje: Data;
  fuso: string;
  parametros: {
    inicio_do_financeiro: Data;
    mercado_pago_desde: Data | null;
    janela_de: Data;
    janela_ate: Data;
  };
  coletor: { versao: string | null; intervalo_minutos: number | null; rodada_ms: number | null } | null;
  fontes: FonteDaVisao[];
  conexao_do_banco: ConexaoDoBanco | null;
  /** null = o retrato não traz (1.x) ou a fonte não leu (2.0 com saldos null). */
  saldos: Saldos | null;
  extrato: LinhaDoExtrato[];
  a_receber: ItemAReceber[];
  /** null = este retrato não traz o bloco (1.x) ou a fonte ainda não está ligada. */
  contratos: { situacao: string; itens: Contrato[] } | null;
  consultas: Consulta[] | null;
  parcelas_do_drive: ParcelaDoDrive[] | null;
  clientes: { id: string; nome: string; link_no_hub: string | null }[];
  resumo_mensal: ResumoMensal[];
  conferencia: {
    lancamentos: ResumoDosLancamentos;
    avisos_abertos: { tipo: string; quantidade: number; mais_antigo_em: Instante | null }[];
    grupo: GrupoDoFinanceiro | null;
  };
  lacunas: Lacuna[];
  /** 2.1.0: os sócios do relatório por sócio (`por_socio.socios`). null = o retrato não traz. */
  socios: string[] | null;
  /** 2.3.0: o livro e as contagens do grupo. null = modo completo, ou o bloco veio torto. */
  grupo_financeiro: GrupoFinanceiro | null;
  /** 2.4.0: o saldo do Mercado Pago direto. Ausente/null = o retrato não traz (antes do 2.4.0 ou chave desligada). */
  saldo_do_mercado_pago?: SaldoDoMercadoPago | null;
}
