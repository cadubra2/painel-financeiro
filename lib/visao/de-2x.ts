import { diaNoEscritorio } from "@/lib/caixa";
import type { Retrato2 } from "@/lib/retrato/validar-2";
import { ordenarExtrato } from "./de-1x";
import type { CasoDaLinha, ClienteRef, Conferencia, GrupoDoFinanceiro, LeituraDoGrupo, Visao } from "./tipos";

type Transacao = Retrato2["extrato"][number];
type Leitura = NonNullable<Transacao["grupo"]>;

const DO_BANCO = new Set(["mercado_pago", "pluggy_conta", "pluggy_cartao"]);

/**
 * Retrato 2.x (coletor v10) → Visão. Quase um a um: o 2.0 já vem com a soma decidida linha a linha
 * (`soma.na_soma`), a conferência e a pessoa. O painel não recalcula a soma; a conferência ele completa com a
 * régua da planilha (regua-da-planilha.ts), a mesma do 1.x.
 * 2.3.0 no modo "só o grupo": a Visão fica SÓ com as linhas do grupo, mesmo que outra escape no retrato.
 */
export function deRetrato2x(r: Retrato2): Visao {
  const modo = r.parametros.fonte_do_painel === "grupo" ? "grupo" : "completo";
  const caso = (c: Transacao["caso"]): CasoDaLinha | null =>
    c ? { id: c.id, area: c.area, advogado: c.advogado, captacao: c.captacao, origem: c.origem, status: c.status } : null;
  const cliente = (c: { id: string | null; nome: string | null }): ClienteRef => ({ id: c.id, nome: c.nome });

  return {
    versao: r.versao_do_contrato,
    maior: 2,
    modo,
    gerado_em: r.gerado_em,
    hoje: diaNoEscritorio(r.gerado_em),
    fuso: r.fuso,
    parametros: {
      inicio_do_financeiro: r.parametros.inicio_do_financeiro,
      mercado_pago_desde: r.parametros.mercado_pago_desde,
      janela_de: r.parametros.janela_de,
      janela_ate: r.parametros.janela_ate,
    },
    coletor: { versao: r.coletor.versao, intervalo_minutos: r.coletor.intervalo_minutos, rodada_ms: r.coletor.rodada_ms },
    fontes: r.fontes.map((f) => ({
      id: f.id,
      nome: f.nome,
      situacao: f.situacao,
      ultima_leitura_em: f.ultima_leitura_em,
      ultimo_dado_em: f.ultimo_dado_em,
      cobre_desde: f.cobre_desde ?? null,
      esperado_a_cada_horas: f.esperado_a_cada_horas,
      registros: f.registros,
      na_janela: f.na_janela ?? null,
      observacao: f.observacao,
    })),
    conexao_do_banco: r.conexao_do_banco
      ? {
          provedor: "pluggy",
          conector: r.conexao_do_banco.conector,
          lida_em: r.conexao_do_banco.lida_em,
          falha_na_leitura: r.conexao_do_banco.falha_na_leitura,
          status: r.conexao_do_banco.status,
          execution_status: r.conexao_do_banco.execution_status,
          erro_codigo: r.conexao_do_banco.erro_codigo,
          ultima_atualizacao_em: r.conexao_do_banco.ultima_atualizacao_em,
          proxima_sincronizacao_em: r.conexao_do_banco.proxima_sincronizacao_em,
          consentimento_expira_em: r.conexao_do_banco.consentimento_expira_em,
          precisa_reconectar: r.conexao_do_banco.precisa_reconectar,
          motivos: r.conexao_do_banco.motivos,
          o_que_fazer: r.conexao_do_banco.o_que_fazer,
        }
      : null,
    saldos: r.saldos
      ? {
          lido_em: r.saldos.lido_em,
          falha_na_leitura: r.saldos.falha_na_leitura,
          contas: r.saldos.contas.map((c) => ({
            id: c.id,
            tipo: c.tipo,
            nome: c.nome,
            saldo_cents: c.saldo_cents ?? 0,
            investido_cents: c.investido_cents,
            cartao: c.cartao
              ? {
                  fatura_aberta_cents: c.cartao.fatura_aberta_cents,
                  limite_total_cents: c.cartao.limite_total_cents,
                  limite_disponivel_cents: c.cartao.limite_disponivel_cents,
                  vencimento: c.cartao.vencimento,
                  pagamento_minimo_cents: c.cartao.pagamento_minimo_cents,
                }
              : null,
            atualizado_pelo_banco_em: c.atualizado_pelo_banco_em,
          })),
        }
      : null,
    extrato: ordenarExtrato(
      r.extrato.filter((t) => modo === "completo" || t.fonte === "grupo_financeiro").map((t) => ({
        id: t.id,
        fonte: t.fonte,
        banco: t.banco,
        conta: t.conta,
        data: t.data,
        data_no_caixa: t.data_no_caixa,
        ocorrido_em: t.ocorrido_em,
        direcao: t.direcao,
        valor_cents: t.valor_cents,
        bruto_cents: t.bruto_cents,
        taxa_cents: t.taxa_cents,
        situacao: t.situacao,
        natureza: t.natureza,
        operacao: t.operacao,
        descricao: t.descricao_curta,
        categoria: {
          plano: t.categoria.plano,
          conta: t.categoria.conta,
          tipo: t.categoria.tipo,
          operacional: t.categoria.operacional,
          tipo_de_entrada: t.categoria.tipo_de_entrada,
          de_onde: t.categoria.de_onde,
        },
        pessoa: t.pessoa
          ? { papel: t.pessoa.papel, nome: t.pessoa.nome, cliente_id: t.pessoa.cliente_id, como_ligou: t.pessoa.como_ligou }
          : null,
        caso: caso(t.caso),
        conferencia: conferenciaDoExtrato(t),
        na_soma: t.soma.na_soma,
        motivo_fora: t.soma.motivo_fora,
        possivel_dobra_com: t.possivel_dobra_com,
        agregada: t.agregada,
        atribuicao:
          t.direcao === "entrada" && t.atribuicao
            ? {
                advogado: t.atribuicao.advogado,
                quem_fechou: t.atribuicao.quem_fechou,
                quem_fechou_de: t.atribuicao.quem_fechou_de,
                socio_moskit: t.atribuicao.socio_moskit ?? null,
                ligada_por: t.atribuicao.ligada_por ?? null,
              }
            : null,
        grupo: t.grupo ? leituraDoGrupo(t.grupo) : null,
        taxa_de: t.taxa_de ?? null,
        distribuicao: t.direcao === "saida" ? (t.distribuicao_aos_socios ?? null) : null,
        // 2.7.0: só nas entradas do Mercado Pago; ausente quando o retrato não traz (o cartão fica só com o total).
        ...(t.fonte === "mercado_pago" && t.direcao === "entrada" && t.liberado_em !== undefined ? { liberado_em: t.liberado_em } : {}),
      })),
    ),
    a_receber: r.a_receber.map((a) => ({
      id: a.id,
      cliente: cliente(a.cliente),
      caso: caso(a.caso),
      origem: a.origem,
      tipo_de_informacao: a.tipo_de_informacao,
      rotulo: a.rotulo,
      valor_cents: a.valor_cents,
      ja_recebido_cents: a.ja_recebido_cents,
      vencimento: a.vencimento,
      referencia_em: a.referencia_em,
      confianca: a.confianca,
      evidencias: a.evidencias,
    })),
    contratos: r.contratos
      ? {
          situacao: r.contratos.situacao,
          itens: r.contratos.itens.map((c) => ({
            id: c.id,
            tipo: c.tipo,
            situacao: c.situacao,
            criado_em: c.criado_em,
            assinado_em: c.assinado_em,
            cliente: cliente(c.cliente),
            caso: caso(c.caso),
            valor_do_contrato_cents: c.valor_do_contrato_cents,
            valor_de: c.valor_de,
            recebido_desde_a_assinatura_cents: c.recebido_desde_a_assinatura_cents,
            ultima_entrada_em: c.ultima_entrada_em,
          })),
        }
      : null,
    consultas: r.consultas.map((c) => ({
      caso_id: c.caso_id,
      cliente: cliente(c.cliente),
      area: c.area,
      advogado: c.advogado,
      captacao: c.captacao,
      origem: c.origem,
      caso_criado_em: c.caso_criado_em,
      consulta_paga_em: c.consulta_paga_em,
      status_do_caso: c.status_do_caso,
      pagamento: c.pagamento,
    })),
    parcelas_do_drive: r.parcelas_do_drive.map((p) => ({
      id: p.id,
      grupo_id: p.grupo_id,
      cliente: cliente(p.cliente),
      tipo: p.tipo,
      forma: p.forma,
      numero: p.numero,
      de: p.de,
      valor_cents: p.valor_cents,
      total_cents: p.total_cents,
      pago_em: p.pago_em,
      mes_da_pasta: p.mes_da_pasta,
    })),
    clientes: r.clientes.map((c) => ({ id: c.id, nome: c.nome, link_no_hub: c.link_no_hub })),
    resumo_mensal: r.resumo_mensal,
    conferencia: {
      lancamentos: r.conferencia.lancamentos,
      avisos_abertos: r.conferencia.avisos_abertos,
      grupo: grupoDoFinanceiro(r.conferencia.grupo),
    },
    lacunas: r.lacunas,
    socios: r.por_socio?.socios ?? null,
    grupo_financeiro: r.grupo_financeiro
      ? {
          fontes_fora_do_modo: r.grupo_financeiro.fontes_fora_do_modo,
          livro: r.grupo_financeiro.livro,
          contagem: r.grupo_financeiro.contagem,
          fora_do_extrato: r.grupo_financeiro.fora_do_extrato.map((f) => ({
            id: f.id,
            data: f.data,
            ocorrido_em: f.ocorrido_em,
            valor_cents: f.valor_cents,
            motivo: f.motivo,
            grupo: leituraDoGrupo(f.grupo),
          })),
        }
      : null,
    saldo_do_mercado_pago: r.saldo_do_mercado_pago
      ? {
          lido_em: r.saldo_do_mercado_pago.lido_em,
          falha_na_leitura: r.saldo_do_mercado_pago.falha_na_leitura,
          disponivel_cents: r.saldo_do_mercado_pago.disponivel_cents,
          a_liberar_cents: r.saldo_do_mercado_pago.a_liberar_cents,
          total_cents: r.saldo_do_mercado_pago.total_cents,
        }
      : null,
  };
}

function leituraDoGrupo(g: Leitura): LeituraDoGrupo {
  return {
    lido_por: g.lido_por,
    confianca: g.confianca,
    valores_divergem: g.valores_divergem,
    valor_sem_rs: g.valor_sem_rs,
    tem_comprovante: g.tem_comprovante,
    tambem_no_banco: g.tambem_no_banco,
    comprovante: g.comprovante ?? null,
    leitura_ia: g.leitura_ia ?? null,
    mes_de_referencia: g.mes_de_referencia ?? null,
    direcao_de: g.direcao_de ?? null,
    data_de: g.data_de ?? null,
    pessoa_de: g.pessoa_de ?? null,
    banco_de: g.banco_de ?? null,
    banco_da_outra_ponta: g.banco_da_outra_ponta ?? null,
    caso_de: g.caso_de ?? null,
    no_hub: g.no_hub ?? null,
  };
}

function grupoDoFinanceiro(g: Retrato2["conferencia"]["grupo"]): GrupoDoFinanceiro {
  return {
    mensagens: g.mensagens,
    com_anexo: g.com_anexo,
    desde_o_inicio: g.desde_o_inicio,
    com_anexo_desde_o_inicio: g.com_anexo_desde_o_inicio,
    ultima_mensagem_em: g.ultima_mensagem_em,
    lidos_por_ia: g.lidos_por_ia,
    lancamentos_com_contato: g.lancamentos_com_contato,
    lancamentos_com_caso: g.lancamentos_com_caso,
    leitura_ia: g.leitura_ia ?? null,
    falhou: g.falhou ?? null,
    pulada: g.pulada ?? null,
    pendentes: g.pendentes ?? null,
    ultima_leitura_ia_em: g.ultima_leitura_ia_em ?? null,
    linhas_com_valor: g.linhas_com_valor ?? null,
    arquivos_sem_valor: g.arquivos_sem_valor ?? null,
  };
}

/**
 * A conferência de cada linha: a que o coletor mandou. Sem `situacao`, a linha da planilha está conferida (é a
 * própria planilha) e a do banco começa não conferida (ou descartada / confirmada no hub). Quem casa banco ×
 * planilha, para as duas versões, é a régua do painel (regua-da-planilha.ts, aplicada em paraVisao).
 */
function conferenciaDoExtrato(t: Transacao): Conferencia {
  const c = t.conferencia;
  const base = { por: c.por, em: c.em, par: c.par, linha_da_planilha: c.linha_da_planilha, par_ids: c.par_ids, lancamento: c.lancamento };
  if (c.situacao != null) return { ...base, situacao: c.situacao };
  // A linha do grupo não é a planilha: sem decisão do coletor, ninguém conferiu.
  if (t.fonte === "grupo_financeiro") return { ...base, situacao: "nao_conferido" };
  if (!DO_BANCO.has(t.fonte)) return { ...base, situacao: "conferido", por: c.por ?? "planilha" };
  if (c.lancamento?.status === "descartado") return { ...base, situacao: "descartado" };
  if (c.lancamento?.status === "confirmado") return { ...base, situacao: "conferido", por: "hub" };
  return { ...base, situacao: "nao_conferido", por: null };
}
