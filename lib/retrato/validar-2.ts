import { z } from "zod";

/**
 * Forma do retrato 2.x (exemplo/retrato.schema-2.0.json, do terminal Dados). O coletor já valida o schema
 * inteiro antes de mandar (inclusive o `texto_seguro` contra CPF/telefone); aqui se confere o que as telas
 * usam, com campos a mais tolerados (2.1, 2.2, 2.3… só ACRESCENTAM). O motivo da recusa nunca ecoa conteúdo.
 * 2.3.0 (coletor v12, FONTE_DO_PAINEL=grupo): `parametros.fonte_do_painel`, a fonte `grupo_financeiro` e o
 * bloco `grupo` em cada linha dela, `conferencia.grupo` com a leitura da IA e `grupo_financeiro` na raiz.
 * 2.4.0 (coletor v13, SALDO_NO_PAINEL=1): `saldo_do_mercado_pago` na raiz e `taxa_de` nas entradas do Mercado Pago.
 * 2.5.0 (coletor v17, DISTRIBUICAO_NO_PAINEL=1): `distribuicao_aos_socios` nas saídas que são distribuição aos sócios.
 * 2.6.0 (coletor v18, AREA_NO_PAINEL=1): `atribuicao.ligada_por` nas entradas que estavam sem área e `como_ligou` "nome_parecido".
 * 2.7.0 (coletor v19, JA_VENDIDO_NO_PAINEL=1): `liberado_em` (o dia em que o Mercado Pago libera) nas entradas do Mercado Pago.
 */

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const mes = z.string().regex(/^\d{4}-\d{2}$/);
const instante = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "instante inválido");
const centavos = z.number().int().nonnegative();
const inteiro = z.number().int();
const texto = z.string().nullable();
const id = z.string().min(1);
const nulo = <T extends z.ZodType>(t: T) => t.nullable();

export const MOTIVOS_FORA = [
  "transferencia_cartao",
  "entrada_pluggy_depois_do_corte",
  "descartado_na_conferencia",
  "removida_pelo_banco",
  "espelho_do_banco",
  "prevista",
  "antes_do_inicio_no_banco",
] as const;

export const TIPOS_DE_ENTRADA = [
  "consulta",
  "contrato_inicial",
  "parcela",
  "exito",
  "mensal",
  "alfa",
  "sucumbencia",
  "parceria",
  "financeira",
  "outra",
] as const;

/** 2.4.0: de onde vêm o bruto e a taxa de uma entrada do Mercado Pago (ENVIO-DO-RETRATO.md, 2.4.0). */
export const ORIGENS_DA_TAXA = ["descricao_do_hub", "sem_diferenca", "pendente", "nao_medida"] as const;
/** 2.6.0 (coletor v18): como a entrada sem área foi ligada a um pagamento/caso (Área das entradas, 18/11). */
export const LIGADA_POR = ["mesmo_documento_antes", "nome_parecido"] as const;
/** 2.5.0 (coletor v17): como a saída foi reconhecida como distribuição aos sócios. */
export const COMO_EH_DISTRIBUICAO = ["documento", "nome", "categoria"] as const;

export const FONTES_DO_EXTRATO = [
  "mercado_pago",
  "pluggy_conta",
  "pluggy_cartao",
  "planilha_entradas",
  "planilha_saidas",
  "planilha_obra",
  // 2.3.0: uma linha do grupo do WhatsApp do Financeiro (só no modo "só o grupo").
  "grupo_financeiro",
] as const;

/**
 * 2.3.0, só nas linhas do grupo: como a linha foi lida e quanto confiar nela. O que vira selo na tela é conferido
 * (enum fechado); o resto, se vier torto, some (null) em vez de recusar o retrato.
 */
const opcional = <T extends z.ZodType>(t: T) => t.nullish().catch(null);
const leituraDoGrupo = z.looseObject({
  lido_por: z.enum(["texto", "ia", "texto_e_ia", "nenhum"]),
  confianca: z.enum(["alta", "media", "baixa"]),
  valores_divergem: z.boolean(),
  valor_sem_rs: z.boolean(),
  tem_comprovante: z.boolean(),
  tambem_no_banco: z.boolean(),
  comprovante: opcional(z.string()),
  leitura_ia: opcional(z.string()),
  mes_de_referencia: opcional(mes),
  direcao_de: opcional(z.string()),
  data_de: opcional(z.string()),
  pessoa_de: opcional(z.string()),
  banco_de: opcional(z.string()),
  banco_da_outra_ponta: opcional(z.string()),
  caso_de: opcional(z.string()),
  no_hub: opcional(z.boolean()),
});

const fonte = z.looseObject({
  id: z.string(),
  nome: z.string(),
  situacao: z.enum(["ok", "atrasada", "parada", "falhou", "nao_configurada", "nao_existe", "so_pela_planilha"]),
  ultima_leitura_em: nulo(instante),
  ultimo_dado_em: z.string().nullable(),
  cobre_desde: nulo(data).optional(),
  esperado_a_cada_horas: z.number().nullable(),
  registros: inteiro.nullable(),
  na_janela: inteiro.nullable().optional(),
  observacao: texto,
});

const casoCurto = z.looseObject({
  id: id,
  area: texto,
  advogado: texto,
  captacao: texto,
  origem: texto,
  status: z.enum(["open", "won", "lost"]),
});

const pessoa = z.looseObject({
  papel: z.enum(["pagador", "cliente", "fornecedor", "estabelecimento"]),
  nome: texto,
  cliente_id: nulo(id),
  como_ligou: texto,
});

const lancamento = z.looseObject({
  status: z.enum(["rascunho", "confirmado", "descartado"]),
  tipo: z.enum(["receita", "despesa"]).nullable(),
  criado_em: instante,
  revisado_em: nulo(instante),
  tem_comprovante: z.boolean(),
  captacao: texto,
  tem_caso: z.boolean(),
});

const transacao = z
  .looseObject({
    id: id,
    fonte: z.enum(FONTES_DO_EXTRATO),
    banco: texto,
    conta: z.enum(["conta_corrente", "cartao_credito"]).nullable(),
    data: data,
    data_no_caixa: data,
    ocorrido_em: nulo(instante),
    direcao: z.enum(["entrada", "saida"]),
    valor_cents: centavos,
    bruto_cents: nulo(centavos),
    taxa_cents: nulo(centavos),
    situacao: z.enum(["pendente", "lancada", "removida", "registrada", "prevista"]),
    natureza: z.enum(["movimento", "transferencia_cartao"]),
    operacao: texto,
    descricao_curta: z.string(),
    categoria: z.looseObject({
      plano: texto,
      conta: texto,
      tipo: texto,
      operacional: z.boolean().nullable(),
      tipo_de_entrada: z.enum(TIPOS_DE_ENTRADA).nullable(),
      de_onde: texto,
    }),
    pessoa: nulo(pessoa),
    caso: nulo(casoCurto),
    conferencia: z.looseObject({
      // Ausente = o coletor não decidiu; o painel aplica a régua da planilha (lib/visao/casar-com-planilha.ts).
      situacao: z.enum(["conferido", "nao_conferido", "descartado"]).nullish(),
      por: texto,
      em: nulo(instante),
      linha_da_planilha: inteiro.nullable(),
      par: z.enum(["casou", "sem_par", "banco_nao_ligado", "antes_do_banco", "nao_se_aplica"]),
      par_ids: z.array(id),
      lancamento: nulo(lancamento),
    }),
    soma: z.looseObject({ na_soma: z.boolean(), motivo_fora: z.enum(MOTIVOS_FORA).nullable() }),
    possivel_dobra_com: z.array(id),
    agregada: z.boolean(),
    // 2.1.0, opcional: uma atribuição torta some (vira null) em vez de recusar o retrato inteiro.
    // 2.2.0 acrescenta `socio_moskit`; torto, só ele vira null.
    atribuicao: z
      .looseObject({
        advogado: texto,
        quem_fechou: texto,
        quem_fechou_de: texto,
        socio_moskit: texto.optional().catch(null),
        // 2.6.0 (coletor v18), opcional: como o coletor ligou a entrada que estava sem área. Torto, some (null).
        ligada_por: opcional(z.enum(LIGADA_POR)),
      })
      .nullish()
      .catch(null),
    grupo: leituraDoGrupo.optional(),
    // 2.4.0, opcional: de onde vêm bruto/taxa. Valor desconhecido some (null) em vez de recusar o retrato.
    taxa_de: opcional(z.enum(ORIGENS_DA_TAXA)),
    // 2.5.0, opcional: a saída é distribuição aos sócios. Valor desconhecido some (null) em vez de recusar o retrato.
    distribuicao_aos_socios: opcional(z.enum(COMO_EH_DISTRIBUICAO)),
    // 2.7.0, opcional: o instante em que o Mercado Pago libera a venda (só entradas do MP). Torto, some (null).
    liberado_em: opcional(instante),
  })
  .refine((t) => t.soma.na_soma === (t.soma.motivo_fora === null), "na_soma e motivo_fora não combinam")
  // Sem o bloco, a linha do grupo não diz se foi lida do texto ou pela IA, nem quanto confiar nela.
  .refine((t) => t.fonte !== "grupo_financeiro" || t.grupo !== undefined, { message: "linha do grupo sem o bloco grupo", path: ["grupo"] });

const contaDoBanco = z.looseObject({
  id: id,
  tipo: z.enum(["conta_corrente", "cartao_credito"]),
  nome: z.string(),
  saldo_cents: inteiro.nullable(),
  investido_cents: inteiro.nullable(),
  cartao: z
    .looseObject({
      fatura_aberta_cents: inteiro.nullable(),
      limite_total_cents: nulo(centavos),
      limite_disponivel_cents: inteiro.nullable(),
      vencimento: nulo(data),
      pagamento_minimo_cents: nulo(centavos),
    })
    .nullable(),
  atualizado_pelo_banco_em: nulo(instante),
});

const clienteRef = z.looseObject({ id: nulo(id), nome: texto });

const ORIGENS_REGISTRADAS = ["planilha_vencimento_sem_recebimento", "parcela_informada"];
const ORIGENS_DEDUZIDAS = [
  "contrato_ganho_sem_entrada",
  "zapsign_assinado_sem_entrada",
  "consulta_paga_sem_entrada",
  "drive_parcela_n_de_m",
  "drive_pagamento_parcial",
];
const ORIGEM_DO_DRIVE = /^drive_[a-z0-9_]+$/;

const recebivel = z
  .looseObject({
    id: id,
    cliente: clienteRef,
    caso: nulo(casoCurto),
    origem: z
      .string()
      .refine((o) => ORIGENS_REGISTRADAS.includes(o) || ORIGENS_DEDUZIDAS.includes(o) || ORIGEM_DO_DRIVE.test(o), "origem desconhecida"),
    tipo_de_informacao: z.enum(["registrado", "deducao"]),
    rotulo: z.string(),
    valor_cents: nulo(centavos),
    ja_recebido_cents: centavos,
    vencimento: nulo(data),
    referencia_em: data,
    confianca: z.enum(["certo", "provavel", "palpite"]),
    evidencias: z.array(z.string()),
  })
  // A mesma trava do 1.1.0: registrado ⇔ origem registrada ⇔ confiança "certo".
  .refine(
    (a) =>
      ORIGENS_REGISTRADAS.includes(a.origem)
        ? a.tipo_de_informacao === "registrado" && a.confianca === "certo"
        : a.tipo_de_informacao === "deducao" && a.confianca !== "certo",
    "tipo_de_informacao/confianca não combinam com a origem",
  );

const contrato = z.looseObject({
  id: id,
  tipo: z.string(),
  situacao: z.enum(["assinado", "pendente", "cancelado"]),
  criado_em: instante,
  assinado_em: nulo(instante),
  cliente: clienteRef,
  caso: nulo(casoCurto),
  valor_do_contrato_cents: nulo(centavos),
  valor_de: texto,
  recebido_desde_a_assinatura_cents: centavos,
  ultima_entrada_em: nulo(data),
});

const consulta = z.looseObject({
  caso_id: id,
  cliente: clienteRef,
  area: texto,
  advogado: texto,
  captacao: texto,
  origem: texto,
  caso_criado_em: instante,
  consulta_paga_em: nulo(instante),
  status_do_caso: z.enum(["open", "won", "lost"]),
  pagamento: z
    .looseObject({ transacao_id: nulo(id), valor_cents: nulo(centavos), data: nulo(data), como_ligou: texto })
    .nullable(),
});

const parcela = z.looseObject({
  id: id,
  grupo_id: id,
  cliente: clienteRef,
  tipo: texto,
  forma: z.string(),
  numero: inteiro.nullable(),
  de: inteiro.nullable(),
  valor_cents: nulo(centavos),
  total_cents: nulo(centavos),
  pago_em: nulo(data),
  mes_da_pasta: nulo(mes),
});

const cliente = z.looseObject({
  id: id,
  nome: z.string(),
  link_no_hub: texto,
  casos: z.array(z.looseObject({ id: id })),
  recebido_na_janela_cents: centavos,
  pagamentos: inteiro,
  primeiro_pagamento_em: nulo(data),
  ultimo_pagamento_em: nulo(data),
});

/** 2.3.0, só no modo "só o grupo": o livro do grupo (na VPS), as contagens e o que ficou fora das somas. */
const grupoFinanceiro = z.looseObject({
  modo: z.literal("so_o_grupo"),
  fontes_fora_do_modo: z.array(z.string()),
  livro: z.looseObject({
    ligado: z.boolean(),
    desde: nulo(data),
    mensagens: inteiro,
    apagadas_no_hub: inteiro,
    linhas: inteiro,
    atualizado_em: nulo(instante),
  }),
  contagem: z.looseObject({
    linhas: inteiro,
    entradas: inteiro,
    saidas: inteiro,
    sem_direcao: inteiro,
    sem_valor: inteiro,
    sem_comprovante: inteiro,
    valores_divergem: inteiro,
    tambem_no_banco: inteiro,
    apagadas_no_hub: inteiro,
    lido_por: z.looseObject({ texto: inteiro, ia: inteiro, texto_e_ia: inteiro, nenhum: inteiro }),
    confianca: z.looseObject({ alta: inteiro, media: inteiro, baixa: inteiro }),
  }),
  fora_do_extrato: z.array(
    z.looseObject({
      id: id,
      data: data,
      ocorrido_em: nulo(instante),
      valor_cents: nulo(centavos),
      motivo: z.enum(["sem_valor", "direcao_desconhecida"]),
      grupo: leituraDoGrupo,
    }),
  ),
});

const conexao = z.looseObject({
  provedor: z.literal("pluggy"),
  conector: texto,
  lida_em: nulo(instante),
  falha_na_leitura: texto,
  status: texto,
  execution_status: texto,
  erro_codigo: texto,
  ultima_atualizacao_em: nulo(instante),
  proxima_sincronizacao_em: nulo(instante),
  consentimento_expira_em: nulo(instante),
  precisa_reconectar: z.boolean(),
  motivos: z.array(z.string()),
  o_que_fazer: texto,
});

export const esquema2 = z.looseObject({
  versao_do_contrato: z.string().regex(/^2\.\d+\.\d+$/),
  gerado_em: instante,
  fuso: z.string(),
  coletor: z.looseObject({ versao: z.string(), intervalo_minutos: z.number().positive(), rodada_ms: inteiro.nullable() }),
  pacote: z.looseObject({ rodada_id: z.string(), parte: inteiro.min(1), de: inteiro.min(1), conteudo_sha256: z.string() }),
  parametros: z.looseObject({
    inicio_do_financeiro: data,
    mercado_pago_desde: nulo(data),
    janela_de: data,
    janela_ate: data,
    previstas_ate: data,
    janela_meses: inteiro,
    modo_do_grupo: z.string(),
    // 2.3.0: ausente = completo. É a chave que muda as telas de modo; valor desconhecido recusa o retrato
    // (o coletor volta sozinho ao completo quando o envio dá 4xx).
    fonte_do_painel: z.enum(["completo", "grupo"]).optional(),
  }),
  fontes: z.array(fonte),
  conexao_do_banco: nulo(conexao),
  saldos: z.looseObject({ lido_em: nulo(instante), falha_na_leitura: texto, contas: z.array(contaDoBanco) }).nullable(),
  extrato: z.array(transacao),
  a_receber: z.array(recebivel),
  contratos: z.looseObject({ situacao: z.enum(["ok", "falhou", "nao_configurada"]), itens: z.array(contrato) }).nullable(),
  consultas: z.array(consulta),
  parcelas_do_drive: z.array(parcela),
  clientes: z.array(cliente),
  resumo_mensal: z.array(
    z.looseObject({
      mes: mes,
      entradas_cents: inteiro,
      despesas_cents: inteiro,
      investimento_expansao_cents: inteiro,
      demais_despesas_cents: inteiro,
    }),
  ),
  conferencia: z.looseObject({
    lancamentos: z.looseObject({
      por_status: z.looseObject({ rascunho: inteiro, confirmado: inteiro, descartado: inteiro }),
      rascunhos_por_idade: z.looseObject({ ate_3_dias: inteiro, de_3_a_7_dias: inteiro, mais_de_7_dias: inteiro }),
      rascunho_mais_antigo_em: nulo(instante),
      confirmados_ultimos_30d: inteiro,
      escondidos_antes_do_inicio: inteiro,
    }),
    avisos_abertos: z.array(z.looseObject({ tipo: z.string(), quantidade: inteiro, mais_antigo_em: nulo(instante) })),
    grupo: z.looseObject({
      mensagens: inteiro,
      com_anexo: inteiro,
      desde_o_inicio: inteiro,
      com_anexo_desde_o_inicio: inteiro,
      ultima_mensagem_em: nulo(instante),
      lidos_por_ia: inteiro,
      lancamentos_com_contato: inteiro,
      lancamentos_com_caso: inteiro,
      // 2.3.0, opcionais: a saúde da leitura dos comprovantes pela IA.
      leitura_ia: opcional(z.enum(["ok", "lendo", "parada"])),
      falhou: opcional(inteiro),
      pulada: opcional(inteiro),
      pendentes: opcional(inteiro),
      ultima_leitura_ia_em: opcional(instante),
      linhas_com_valor: opcional(inteiro),
      arquivos_sem_valor: opcional(inteiro),
    }),
  }),
  lacunas: z.array(z.looseObject({ codigo: z.string(), gravidade: z.enum(["info", "atencao", "grave"]), texto: z.string(), o_que_fazer: texto })),
  por_captacao_e_advogado: z.unknown().optional(),
  // 2.1.0, opcional. O painel só usa a lista de sócios; as somas ele refaz pelo `extrato[].atribuicao`.
  por_socio: z
    .looseObject({ socios: z.array(z.string().min(1)).max(10) })
    .nullish()
    .catch(null),
  // 2.3.0, só no modo grupo. Torto, some (null): as telas mostram as linhas mesmo sem as contagens.
  grupo_financeiro: grupoFinanceiro.nullish().catch(null),
  // 2.4.0, opcional: o saldo do Mercado Pago lido direto na API. Torto, some (null): a tela fica com o Pluggy.
  saldo_do_mercado_pago: z
    .looseObject({
      lido_em: nulo(instante),
      falha_na_leitura: texto,
      disponivel_cents: inteiro.nullable(),
      a_liberar_cents: inteiro.nullable(),
      total_cents: inteiro.nullable(),
    })
    .nullish()
    .catch(null),
});

export type Retrato2 = z.infer<typeof esquema2>;
