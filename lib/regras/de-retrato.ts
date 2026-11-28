/**
 * Tradutor: retrato do coletor (retrato.schema.json, versão 1.x) → entrada das regras.
 * É o ÚNICO arquivo que muda quando o contrato do retrato muda.
 *
 * Decisões de tradução (todas testadas em de-retrato.test.ts):
 * - tipo_de_informacao (1.1.0): só "registrado" é dívida certa e entra na régua; "deducao" vira
 *   "conferir antes de cobrar" (nunca contato com o cliente antes de confirmar).
 * - a_receber → recebíveis em aberto, com a confiança do coletor. Sem vencimento: referência + prazo
 *   (vencimento ESTIMADO). drive_parcela_n_de_m (1.3.0): honorário DEDUZIDO do Drive; a referência já é a
 *   data provável da próxima parcela (pagamento da N + 30 dias), então ela é o vencimento ESTIMADO, sem prazo.
 *   drive_pagamento_parcial (1.4.0): valor = total B, ja_recebido = soma dos A pagos; o em aberto é a diferença,
 *   e a referência (último pagamento + 30 dias) também é o vencimento ESTIMADO.
 *   Encaixe genérico: QUALQUER outra origem "drive_*" é tratada igual — honorário deduzido do Drive, nunca certo.
 *   Consulta sem valor: valor de referência (ESTIMADO). Contrato sem valor:
 *   valor DESCONHECIDO (vira alerta de cadastro, não entra na fila).
 * - planilha.entradas COM data de recebimento → recebíveis já pagos (base da inadimplência e do prazo
 *   médio). As SEM recebimento já vêm em a_receber e não são lidas de novo (senão contariam duas vezes).
 * - planilha.saidas → despesas por categoria (coluna "conta"), no mês do vencimento (coluna A).
 *   A obra fica de fora (investimento, não custeio).
 * - movimentos: fora do caixa = descartado; rascunho do hub = rascunho; pendente do banco = pendente.
 * - casos ganhos com valor → contratos (ticket por área).
 */
import { dataNoFuso, dataValida, somarDias } from "./datas";
import type {
  AvisoAberto, Confianca, Contrato, DataISO, DeducaoDoDrive, Despesa, EntradaDasRegras, Fonte, Movimento, OrigemDoRecebivel, Recebivel,
} from "./tipos";

// ------------------------------------------------- forma do retrato (subconjunto que as regras leem)

type Nul<T> = T | null;

export interface RetratoV1 {
  versao_do_contrato: string;
  gerado_em: string;
  movimentos: {
    id: string;
    fonte: "pluggy" | "mercado_pago";
    data: DataISO;
    data_no_caixa: DataISO;
    direcao: "entrada" | "saida";
    valor_cents: number;
    situacao: "pendente" | "lancada";
    natureza: "movimento" | "transferencia_cartao";
    no_caixa: boolean;
    estabelecimento: Nul<string>;
    lancamento: Nul<{ status: "rascunho" | "confirmado" | "descartado"; criado_em: string }>;
    possivel_dobra_com: string[];
  }[];
  planilha: {
    lida_em: Nul<string>;
    entradas: {
      id: string;
      vencimento: Nul<DataISO>;
      recebimento: Nul<DataISO>;
      conta: Nul<string>;
      area: Nul<string>;
      cliente: Nul<string>;
      cliente_id: Nul<string>;
      valor_cents: number;
    }[];
    saidas: {
      id: string;
      vencimento: Nul<DataISO>;
      pagamento: Nul<DataISO>;
      plano: Nul<string>;
      conta: Nul<string>;
      valor_cents: number;
    }[];
  };
  avisos_abertos: AvisoAberto[];
  clientes: {
    id: string;
    nome: string;
    telefone_final: Nul<string>;
    casos: {
      id: string;
      area: Nul<string>;
      status: "open" | "won" | "lost";
      valor_do_contrato_cents: Nul<number>;
      ganho_em: Nul<string>;
      responsavel: Nul<string>;
    }[];
    recebido_na_janela_cents: number;
    link_no_hub: Nul<string>;
  }[];
  a_receber: {
    id: string;
    cliente_id: string;
    caso_id: Nul<string>;
    origem:
      | "planilha_vencimento_sem_recebimento"
      | "contrato_ganho_sem_entrada"
      | "zapsign_assinado_sem_entrada"
      | "consulta_paga_sem_entrada"
      | "parcela_informada"
      | "drive_parcela_n_de_m"
      | "drive_pagamento_parcial"
      | `drive_${string}`;
    /** 1.1.0: registrado = dívida escrita numa fonte; deducao = cruzamento do coletor. */
    tipo_de_informacao?: "registrado" | "deducao";
    rotulo: string;
    valor_cents: Nul<number>;
    ja_recebido_cents: number;
    vencimento: Nul<DataISO>;
    referencia_em: DataISO;
    confianca: Confianca;
    evidencias: string[];
  }[];
  fontes: {
    id: string;
    nome: string;
    situacao: NonNullable<Fonte["situacao"]>;
    ultima_leitura_em: Nul<string>;
    ultimo_dado_em: Nul<string>;
    esperado_a_cada_horas: Nul<number>;
    observacao: Nul<string>;
  }[];
}

export interface OpcoesDoTradutor {
  /** Sem vencimento registrado: vence N dias depois da referência (assinatura/ganho/consulta). */
  prazo_sem_vencimento_dias?: number;
  /** Valor de referência da consulta quando o coletor não sabe o valor (R$ 350,00). */
  valor_da_consulta_centavos?: number;
}

/** Nome que o Painel importa. */
export type Retrato = RetratoV1;

export const VERSAO_SUPORTADA = 1;

/**
 * Dedução NUNCA é certa (o schema 1.1.0 trava isso; se vier "certo" numa dedução, rebaixa para
 * "provavel"). Sem tipo_de_informacao (retrato 1.0.0): só as origens de dívida escrita contam como certo.
 */
export function confiancaDoItem(a: RetratoV1["a_receber"][number]): Confianca {
  const deducao =
    a.tipo_de_informacao !== undefined
      ? a.tipo_de_informacao === "deducao"
      : a.origem !== "planilha_vencimento_sem_recebimento" && a.origem !== "parcela_informada";
  if (!deducao) return "certo";
  return a.confianca === "certo" ? "provavel" : a.confianca;
}

/** Tipo da dedução do Drive pela origem do retrato; null = não é do Drive. */
export function deducaoDoDrive(origem: string): DeducaoDoDrive | null {
  if (origem === "drive_parcela_n_de_m") return "parcela";
  if (origem === "drive_pagamento_parcial") return "parcial";
  return /^drive_[a-z0-9_]+$/.test(origem) ? "outra" : null;
}

const ORIGEM: Record<string, OrigemDoRecebivel> = {
  planilha_vencimento_sem_recebimento: "parcela_planilha",
  parcela_informada: "parcela_planilha",
  contrato_ganho_sem_entrada: "contrato",
  zapsign_assinado_sem_entrada: "contrato",
  consulta_paga_sem_entrada: "consulta",
  drive_parcela_n_de_m: "honorario",
  drive_pagamento_parcial: "honorario",
};

function paraData(v: Nul<string> | undefined): DataISO | null {
  if (!v) return null;
  if (dataValida(v)) return v;
  try {
    return dataNoFuso(v);
  } catch {
    return null;
  }
}

function areaDoRotulo(rotulo: string): string | null {
  const partes = rotulo.split("·");
  if (partes.length < 2) return null;
  return partes[1]!.replace(/\(.*\)/, "").trim() || null;
}

export function deRetrato(retrato: RetratoV1, op: OpcoesDoTradutor = {}): EntradaDasRegras {
  const maior = Number(String(retrato.versao_do_contrato).split(".")[0]);
  if (!Number.isFinite(maior) || maior > VERSAO_SUPORTADA) {
    throw new Error(`versão do retrato não suportada: ${retrato.versao_do_contrato} (as regras leem até ${VERSAO_SUPORTADA}.x)`);
  }
  const prazo = op.prazo_sem_vencimento_dias ?? 5;
  const valorConsulta = op.valor_da_consulta_centavos ?? 35_000;

  const clientes = new Map(retrato.clientes.map((c) => [c.id, c]));
  const casos = new Map(retrato.clientes.flatMap((c) => c.casos.map((k) => [k.id, k] as const)));

  // 1) O que está em aberto (a_receber)
  const emAberto: Recebivel[] = retrato.a_receber.map((a) => {
    const cliente = clientes.get(a.cliente_id);
    const caso = a.caso_id ? casos.get(a.caso_id) : undefined;
    const drive = deducaoDoDrive(a.origem);
    const origem = ORIGEM[a.origem] ?? (drive ? "honorario" : "outro");
    const semValor = a.valor_cents === null;
    const consultaSemValor = semValor && origem === "consulta";
    const vencimento = a.vencimento ?? (drive ? a.referencia_em : somarDias(a.referencia_em, prazo));
    return {
      id: a.id,
      cliente_id: a.cliente_id,
      cliente_nome: cliente?.nome ?? "Cliente sem nome no retrato",
      telefone_final: cliente?.telefone_final ?? null,
      origem,
      area: caso?.area ?? areaDoRotulo(a.rotulo),
      descricao: a.rotulo,
      valor_centavos: a.valor_cents ?? (consultaSemValor ? valorConsulta : 0),
      pago_centavos: a.ja_recebido_cents,
      emitido_em: a.referencia_em,
      vencimento,
      vencimento_estimado: a.vencimento === null,
      valor_estimado: consultaSemValor,
      valor_desconhecido: semValor && !consultaSemValor,
      tem_contrato_assinado: origem === "contrato" || caso?.status === "won",
      caso_em_andamento: caso !== undefined && caso.status !== "lost",
      sem_entrada: a.origem === "contrato_ganho_sem_entrada" || a.origem === "zapsign_assinado_sem_entrada",
      cliente_ja_pagou: (cliente?.recebido_na_janela_cents ?? 0) > 0,
      confianca: confiancaDoItem(a),
      responsavel: caso?.responsavel ?? null,
      link_no_hub: cliente?.link_no_hub ?? null,
      evidencias: a.evidencias.slice(0, 5),
      deducao_do_drive: drive,
    };
  });

  // 2) O que já foi pago (planilha com recebimento) — base de inadimplência e prazo médio
  const pagos: Recebivel[] = retrato.planilha.entradas
    .filter((l) => dataValida(l.recebimento))
    .map((l) => ({
      id: l.id,
      cliente_id: l.cliente_id ?? l.id,
      cliente_nome: l.cliente ?? "—",
      origem: "parcela_planilha" as const,
      area: l.area,
      descricao: l.conta,
      valor_centavos: l.valor_cents,
      pago_centavos: l.valor_cents,
      pago_em: l.recebimento,
      vencimento: l.vencimento ?? l.recebimento,
      confianca: "certo" as const,
    }));

  // 3) Movimentos do extrato
  const movimentos: Movimento[] = retrato.movimentos.map((m) => {
    const estado: Movimento["estado"] =
      !m.no_caixa || m.lancamento?.status === "descartado"
        ? "descartado"
        : m.lancamento?.status === "rascunho"
          ? "rascunho"
          : m.situacao === "pendente"
            ? "pendente"
            : "confirmado";
    return {
      id: m.id,
      data: m.data_no_caixa,
      tipo: m.natureza === "transferencia_cartao" ? "transferencia" : m.direcao,
      valor_centavos: m.valor_cents,
      fonte: m.fonte,
      estado,
      categoria: m.estabelecimento,
      criado_em: paraData(m.lancamento?.criado_em),
      possivel_dobra_de: m.possivel_dobra_com[0] ?? null,
    };
  });

  // 4) Despesas por categoria (planilha)
  const despesas: Despesa[] = retrato.planilha.saidas.flatMap((s) => {
    const data = s.vencimento ?? s.pagamento;
    if (!dataValida(data)) return [];
    return [{ id: s.id, data, valor_centavos: s.valor_cents, categoria: s.conta ?? s.plano }];
  });

  // 5) Contratos = casos ganhos (com data)
  const contratos: Contrato[] = retrato.clientes.flatMap((c) =>
    c.casos.flatMap((k) => {
      const assinado = k.status === "won" ? paraData(k.ganho_em) : null;
      if (!assinado) return [];
      return [{
        id: k.id,
        cliente_id: c.id,
        cliente_nome: c.nome,
        telefone_final: c.telefone_final,
        area: k.area,
        assinado_em: assinado,
        valor_total_centavos: k.valor_do_contrato_cents ?? 0,
      }];
    }),
  );

  // 6) Fontes
  const fontes: Fonte[] = retrato.fontes.map((f) => ({
    id: f.id,
    nome: f.nome,
    ultima_leitura: f.ultima_leitura_em,
    ultimo_dado: paraData(f.ultimo_dado_em),
    leitura_a_cada_horas: f.esperado_a_cada_horas,
    situacao: f.situacao,
    observacao: f.observacao,
  }));

  return {
    gerado_em: retrato.gerado_em,
    recebiveis: [...emAberto, ...pagos],
    movimentos,
    contratos,
    fontes,
    despesas,
    avisos: retrato.avisos_abertos,
  };
}
