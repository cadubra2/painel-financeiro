import { diaNoEscritorio, limparNome } from "@/lib/caixa";
import type { MovimentoDoRetrato, Retrato } from "@/lib/retrato/tipos";
import { casarComPlanilha } from "./casar-com-planilha";
import type { Categoria, LinhaDoExtrato, MotivoFora, TipoDeEntrada, Visao } from "./tipos";

/**
 * Retrato 1.x (coletor v9, o que a VPS manda hoje) → Visão.
 *
 * A soma segue a regra do 1.x (schema 1.6.0, `movimentos` e `inicio_do_financeiro`): antes de
 * inicio_do_financeiro o caixa é a planilha; dali em diante é o extrato do banco (`no_caixa`). A planilha
 * desse período aparece toda, fora da soma, com o motivo `regra_de_data_1x`. A soma não casa linha a linha
 * (isso só chega com o 2.0); a CONFERÊNCIA casa: o movimento do banco com linha igual na planilha está conferido
 * (casar-com-planilha.ts).
 */
export function deRetrato1x(r: Retrato): Visao {
  const hoje = diaNoEscritorio(r.gerado_em);
  const inicio = r.parametros.inicio_do_financeiro;
  const nomeDoCliente = new Map(r.clientes.map((c) => [c.id, c.nome]));

  /** Linha da planilha já paga: antes do início é a soma; depois, quem soma é o banco. */
  const somaDaPlanilha = (dia: string | null): { na_soma: boolean; motivo_fora: MotivoFora | null } => {
    if (!dia || dia > hoje) return { na_soma: false, motivo_fora: "prevista" };
    if (dia >= inicio) return { na_soma: false, motivo_fora: "regra_de_data_1x" };
    return { na_soma: true, motivo_fora: null };
  };

  // A Júlia confere na planilha: o movimento com linha igual em 4. Entradas / 5. Saídas está conferido.
  const casou = casarComPlanilha(
    r.movimentos
      .filter((m) => m.lancamento?.status !== "descartado")
      .map((m) => ({ id: m.id, direcao: m.direcao, valor_cents: m.valor_cents, datas: [m.data, m.data_no_caixa] })),
    [
      ...r.planilha.entradas.flatMap((e) =>
        e.recebimento ? [{ id: e.id, linha: e.linha, direcao: "entrada" as const, valor_cents: e.valor_cents, data: e.recebimento }] : [],
      ),
      ...r.planilha.saidas.flatMap((s) =>
        s.pagamento ? [{ id: s.id, linha: s.linha, direcao: "saida" as const, valor_cents: s.valor_cents, data: s.pagamento }] : [],
      ),
    ],
  );
  const parDaPlanilha = new Map([...casou].map(([movimento, p]) => [p.id, movimento]));

  const conferidoNaPlanilha = (id: string, linha: number | null) => {
    const doBanco = parDaPlanilha.get(id);
    return {
      situacao: "conferido" as const,
      por: "planilha",
      em: null,
      par: doBanco ? ("casou" as const) : null,
      linha_da_planilha: linha,
      par_ids: doBanco ? [doBanco] : [],
      lancamento: null,
    };
  };

  const extrato: LinhaDoExtrato[] = [];

  for (const m of r.movimentos) {
    const naPlanilha = casou.get(m.id);
    const confirmadoNoHub = m.lancamento?.status === "confirmado";
    const situacaoDaConferencia =
      m.lancamento?.status === "descartado" ? "descartado" : confirmadoNoHub || naPlanilha ? "conferido" : "nao_conferido";
    extrato.push({
      id: m.id,
      fonte: m.fonte === "mercado_pago" ? "mercado_pago" : m.conta === "cartao_credito" ? "pluggy_cartao" : "pluggy_conta",
      banco: "Mercado Pago",
      conta: m.conta === "outra" ? null : m.conta,
      data: m.data,
      data_no_caixa: m.data_no_caixa,
      ocorrido_em: null,
      direcao: m.direcao,
      valor_cents: m.valor_cents,
      bruto_cents: null,
      taxa_cents: null,
      situacao: m.situacao,
      natureza: m.natureza,
      operacao: m.operacao,
      descricao: descricaoDoMovimento(m),
      categoria: null,
      pessoa: m.pagador
        ? { papel: "pagador", nome: m.pagador.nome, cliente_id: m.pagador.cliente_id, como_ligou: m.pagador.como_ligou }
        : m.estabelecimento
          ? { papel: "estabelecimento", nome: m.estabelecimento, cliente_id: null, como_ligou: null }
          : null,
      caso: m.lancamento?.captacao
        ? { id: null, area: null, advogado: null, captacao: m.lancamento.captacao, origem: null, status: null }
        : null,
      conferencia: {
        situacao: situacaoDaConferencia,
        por: confirmadoNoHub ? "hub" : naPlanilha ? "planilha" : null,
        em: m.lancamento?.revisado_em ?? null,
        par: naPlanilha ? "casou" : null,
        linha_da_planilha: naPlanilha?.linha ?? null,
        par_ids: naPlanilha ? [naPlanilha.id] : [],
        lancamento: m.lancamento,
      },
      na_soma: m.no_caixa,
      motivo_fora: m.no_caixa ? null : (m.motivo_fora_do_caixa ?? "regra_de_data_1x"),
      possivel_dobra_com: m.possivel_dobra_com,
      agregada: false,
      atribuicao: null,
      grupo: null,
    });
  }

  for (const e of r.planilha.entradas) {
    // Vencimento sem recebimento não é transação: já está em a_receber (planilha_vencimento_sem_recebimento).
    if (!e.recebimento) continue;
    const dia = e.recebimento;
    const soma = somaDaPlanilha(e.recebimento);
    extrato.push({
      id: e.id,
      fonte: "planilha_entradas",
      banco: e.banco,
      conta: null,
      data: dia,
      data_no_caixa: dia,
      ocorrido_em: null,
      direcao: "entrada",
      valor_cents: e.valor_cents,
      bruto_cents: null,
      taxa_cents: null,
      situacao: e.recebimento <= hoje ? "registrada" : "prevista",
      natureza: "movimento",
      operacao: null,
      descricao: [e.conta ? limparNome(e.conta) : "Entrada", e.area].filter(Boolean).join(" · "),
      categoria: { plano: e.plano, conta: e.conta, tipo: null, operacional: null, tipo_de_entrada: tipoDeEntrada(e.conta), de_onde: "planilha" },
      pessoa:
        e.cliente || e.cliente_id
          ? {
              papel: "cliente",
              nome: e.cliente ?? (e.cliente_id ? (nomeDoCliente.get(e.cliente_id) ?? null) : null),
              cliente_id: e.cliente_id,
              como_ligou: "nome_da_planilha",
            }
          : null,
      caso: { id: null, area: e.area, advogado: null, captacao: e.captacao, origem: e.meio, status: null },
      conferencia: conferidoNaPlanilha(e.id, e.linha),
      ...soma,
      possivel_dobra_com: [],
      agregada: false,
      atribuicao: null,
      grupo: null,
    });
  }

  for (const s of r.planilha.saidas) {
    const dia = s.pagamento ?? s.vencimento ?? r.parametros.janela_ate;
    const soma = s.pagamento ? somaDaPlanilha(s.pagamento) : { na_soma: false, motivo_fora: "prevista" as const };
    const categoria: Categoria = { plano: s.plano, conta: s.conta, tipo: s.tipo, operacional: s.operacional, tipo_de_entrada: null, de_onde: "planilha" };
    extrato.push({
      id: s.id,
      fonte: "planilha_saidas",
      banco: s.banco,
      conta: null,
      data: dia,
      data_no_caixa: dia,
      ocorrido_em: null,
      direcao: "saida",
      valor_cents: s.valor_cents,
      bruto_cents: null,
      taxa_cents: null,
      situacao: s.pagamento && s.pagamento <= hoje ? "registrada" : "prevista",
      natureza: "movimento",
      operacao: null,
      descricao: limparNome(s.conta ?? s.plano ?? "Saída"),
      categoria,
      pessoa: null,
      caso: null,
      conferencia: conferidoNaPlanilha(s.id, s.linha),
      ...soma,
      possivel_dobra_com: [],
      agregada: s.agregada,
      atribuicao: null,
      grupo: null,
    });
  }

  for (const o of r.planilha.obra) {
    const dia = o.pagamento ?? o.compra ?? r.parametros.janela_ate;
    const soma = o.pagamento ? somaDaPlanilha(o.pagamento) : { na_soma: false, motivo_fora: "prevista" as const };
    extrato.push({
      id: o.id,
      fonte: "planilha_obra",
      banco: o.banco,
      conta: null,
      data: dia,
      data_no_caixa: dia,
      ocorrido_em: null,
      direcao: "saida",
      valor_cents: o.valor_cents,
      bruto_cents: null,
      taxa_cents: null,
      situacao: o.pagamento && o.pagamento <= hoje ? "registrada" : "prevista",
      natureza: "movimento",
      operacao: null,
      descricao: ["Obra", o.grupo].filter(Boolean).join(" · "),
      categoria: { plano: "Obra do escritório novo", conta: o.grupo, tipo: null, operacional: false, tipo_de_entrada: null, de_onde: "planilha" },
      pessoa: null,
      caso: null,
      conferencia: conferidoNaPlanilha(o.id, o.linha),
      ...soma,
      possivel_dobra_com: [],
      agregada: false,
      atribuicao: null,
      grupo: null,
    });
  }

  const casoPorId = new Map(r.clientes.flatMap((c) => c.casos.map((k) => [k.id, k] as const)));

  return {
    versao: r.versao_do_contrato,
    maior: 1,
    modo: "completo",
    gerado_em: r.gerado_em,
    hoje,
    fuso: r.fuso,
    parametros: {
      inicio_do_financeiro: inicio,
      mercado_pago_desde: r.parametros.mercado_pago_desde ?? null,
      janela_de: r.parametros.janela_de,
      janela_ate: r.parametros.janela_ate,
    },
    coletor: null,
    fontes: r.fontes.map((f) => ({ ...f, cobre_desde: null, na_janela: null })),
    conexao_do_banco: r.conexao_do_banco ?? null,
    saldos: null,
    extrato: ordenarExtrato(extrato),
    a_receber: r.a_receber.map((a) => {
      const k = a.caso_id ? casoPorId.get(a.caso_id) : undefined;
      return {
        id: a.id,
        cliente: { id: a.cliente_id, nome: nomeDoCliente.get(a.cliente_id) ?? null },
        caso: k
          ? { id: k.id, area: k.area, advogado: k.responsavel, captacao: k.captacao, origem: null, status: k.status }
          : null,
        origem: a.origem,
        tipo_de_informacao: a.tipo_de_informacao,
        rotulo: a.rotulo,
        valor_cents: a.valor_cents,
        ja_recebido_cents: a.ja_recebido_cents,
        vencimento: a.vencimento,
        referencia_em: a.referencia_em,
        confianca: a.confianca,
        evidencias: a.evidencias,
      };
    }),
    contratos: null,
    consultas: null,
    parcelas_do_drive: null,
    clientes: r.clientes.map((c) => ({ id: c.id, nome: c.nome, link_no_hub: c.link_no_hub ?? null })),
    resumo_mensal: r.planilha.resumo_mensal,
    conferencia: {
      lancamentos: {
        por_status: r.lancamentos.por_status,
        rascunhos_por_idade: r.lancamentos.rascunhos_por_idade,
        rascunho_mais_antigo_em: r.lancamentos.rascunho_mais_antigo_em,
        confirmados_ultimos_30d: r.lancamentos.confirmados_ultimos_30d ?? null,
        escondidos_antes_do_inicio: r.lancamentos.escondidos_antes_do_inicio ?? null,
      },
      avisos_abertos: r.avisos_abertos.map((a) => ({ tipo: a.tipo, quantidade: a.quantidade, mais_antigo_em: a.mais_antigo_em ?? null })),
      grupo: null,
    },
    lacunas: r.lacunas,
    socios: null,
    grupo_financeiro: null,
  };
}

/** Mais novo primeiro; no mesmo dia, pelo instante quando houver, depois pelo id (ordem estável). */
export function ordenarExtrato(xs: LinhaDoExtrato[]): LinhaDoExtrato[] {
  return xs.sort(
    (a, b) =>
      b.data.localeCompare(a.data) || (b.ocorrido_em ?? "").localeCompare(a.ocorrido_em ?? "") || a.id.localeCompare(b.id),
  );
}

const OPERACAO: Record<string, [string, string]> = {
  pix: ["Pix recebido", "Pix enviado"],
  boleto: ["Boleto recebido", "Boleto pago"],
  cartao: ["Cartão (estorno)", "Cartão"],
  transferencia: ["Transferência recebida", "Transferência enviada"],
  tarifa: ["Tarifa (devolvida)", "Tarifa"],
  rendimento: ["Rendimento", "Rendimento (ajuste)"],
  liberacao_mp: ["Liberação do Mercado Pago", "Liberação do Mercado Pago"],
  outro: ["Entrada", "Saída"],
};

function descricaoDoMovimento(m: MovimentoDoRetrato): string {
  if (m.natureza === "transferencia_cartao") return "Pagamento da fatura do cartão";
  const par = OPERACAO[m.operacao] ?? (["Entrada", "Saída"] as const);
  const base = m.direcao === "entrada" ? par[0] : par[1];
  return m.estabelecimento ? `${base} · ${m.estabelecimento}` : base;
}

/** A conta da planilha de entradas ("Valor Inicial", "Parcela", "Êxito"…) → tipo de entrada do 2.0. */
export function tipoDeEntrada(conta: string | null): TipoDeEntrada | null {
  if (!conta) return null;
  const c = conta
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (c.includes("consulta")) return "consulta";
  if (c.includes("inicial") || c.includes("entrada de contrato")) return "contrato_inicial";
  if (c.includes("parcela")) return "parcela";
  if (c.includes("exito")) return "exito";
  if (c.includes("mensal")) return "mensal";
  if (c.includes("alfa")) return "alfa";
  if (c.includes("sucumb")) return "sucumbencia";
  if (c.includes("parceri")) return "parceria";
  if (c.includes("financ") || c.includes("rendiment")) return "financeira";
  return "outra";
}
