import { limparNome, mesAnterior, rotuloDoMes } from "@/lib/caixa";
import { ehDistribuicao } from "./distribuicao";
import type { ConfiancaDoGrupo, FonteDaLinha, ItemAReceber, LidoPor, LinhaDoExtrato, SituacaoDaConferencia, TipoDeEntrada, Visao } from "./tipos";

/**
 * Somas e filtros das telas. Uma regra só, a do contrato 2.0: soma `valor_cents` das linhas com
 * `na_soma`, entradas menos saídas, por `data_no_caixa`. Nada aqui tira linha da soma por conta própria:
 * a possível dobra é só marcada.
 */

export interface Totais {
  entradas: number;
  /** Só despesa: a distribuição aos sócios fica de fora (18/11/2026). */
  saidas: number;
  /** Entradas − despesas. A distribuição aos sócios NÃO entra: o caixa depois dela é `resultado − distribuicao`. */
  resultado: number;
  /** Distribuição aos sócios (divisão de lucro), à parte. */
  distribuicao: number;
  linhas: number;
}

export interface Periodo {
  de: string;
  ate: string;
  rotulo: string;
}

export function totais(linhas: LinhaDoExtrato[]): Totais {
  let entradas = 0;
  let saidas = 0;
  let distribuicao = 0;
  let n = 0;
  for (const l of linhas) {
    if (!l.na_soma) continue;
    n++;
    if (l.direcao === "entrada") entradas += l.valor_cents;
    else if (ehDistribuicao(l)) distribuicao += l.valor_cents;
    else saidas += l.valor_cents;
  }
  return { entradas, saidas, resultado: entradas - saidas, distribuicao, linhas: n };
}

export function noPeriodo(l: LinhaDoExtrato, p: { de: string; ate: string }): boolean {
  return l.data_no_caixa >= p.de && l.data_no_caixa <= p.ate;
}

export function totaisDoPeriodo(v: Visao, p: { de: string; ate: string }): Totais {
  return totais(v.extrato.filter((l) => noPeriodo(l, p)));
}

/** Último dia do mês 'AAAA-MM'. */
export function fimDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mes}-${String(d).padStart(2, "0")}`;
}

/** O mesmo dia em outro mês, sem passar do fim dele (31/10 → 30/09). */
export function mesmoDiaEm(mes: string, dia: string): string {
  const fim = fimDoMes(mes);
  const d = `${mes}-${dia.slice(8, 10)}`;
  return d > fim ? fim : d;
}

export interface Comparacao {
  rotulo: string;
  ate_o_mesmo_dia: Totais;
  mes_inteiro: Totais;
  periodo: Periodo;
  /** A janela do retrato não cobre o mês todo: o número é parcial. */
  incompleto: boolean;
}

export interface Agora {
  hoje: Totais;
  mes: Totais & { periodo: Periodo };
  mes_passado: Comparacao;
  ano_passado: Comparacao | null;
  /** Do mês atual: o que ainda falta entrar (a_receber com vencimento no mês, saldo restante). */
  a_receber_do_mes: { registrado: number; deducao: number; itens: number; vencido_antes: number };
  /** Transações do banco no mês que ainda não estão na planilha da Júlia (entram na soma do mesmo jeito). */
  nao_conferidas_do_mes: { linhas: number; valor: number };
  /** Liberações de assinatura ALFA esperando a linha "ALFA Mercado Pago" do fim do mês (não é falta de lançamento). */
  aguardando_do_mes: { linhas: number; valor: number };
  dobras_do_mes: number;
  obra_do_mes: number;
  /**
   * Linhas do BANCO do mês fora da soma porque o lançamento foi descartado no hub (painel × faturamento, 18/11/2026:
   * o descarte em lote de 17/11 tirou R$ 50 mil do Mercado Pago do "Entrou" sem aviso). A tela avisa quando > 0.
   */
  descartadas_do_mes: { linhas: number; valor: number; entradas: number; saidas: number };
  /** Distribuição aos sócios no mês (na soma do banco, fora do Saiu): quantos pagamentos e quanto. */
  distribuicao_do_mes: { linhas: number; valor: number };
}

const DO_BANCO_NO_AGORA = new Set<FonteDaLinha>(["mercado_pago", "pluggy_conta", "pluggy_cartao"]);

function comparar(v: Visao, mes: string, rotulo: string): Comparacao {
  const ate = mesmoDiaEm(mes, v.hoje);
  const periodo = { de: `${mes}-01`, ate: fimDoMes(mes), rotulo };
  return {
    rotulo,
    ate_o_mesmo_dia: totaisDoPeriodo(v, { de: `${mes}-01`, ate }),
    mes_inteiro: totaisDoPeriodo(v, periodo),
    periodo,
    incompleto: `${mes}-01` < v.parametros.janela_de,
  };
}

export function restante(a: ItemAReceber): number {
  return a.valor_cents === null ? 0 : Math.max(0, a.valor_cents - a.ja_recebido_cents);
}

/** O dia que põe o item a receber num mês: o vencimento; sem vencimento, a data de referência. */
export function dataDoItem(a: ItemAReceber): string {
  return a.vencimento ?? a.referencia_em;
}

/**
 * A obra no Saiu do mês: a linha da 11. Obra que conta e a compra no cartão casada com uma linha da Obra (essa conta pelo
 * banco e a linha da planilha fica como espelho). Conciliação de 27/10/2026: só a Obra dava R$ 11.612, faltavam R$ 3.131.
 */
function obraDoMes(v: Visao, doMes: LinhaDoExtrato[]): number {
  const daObra = new Set(v.extrato.filter((l) => l.fonte === "planilha_obra").map((l) => l.id));
  return doMes
    .filter((l) => l.na_soma && (daObra.has(l.id) || l.conferencia.par_ids.some((id) => daObra.has(id))))
    .reduce((t, l) => t + l.valor_cents, 0);
}

function descartadas(doMes: LinhaDoExtrato[]): Agora["descartadas_do_mes"] {
  const fora = doMes.filter((l) => DO_BANCO_NO_AGORA.has(l.fonte) && !l.na_soma && l.motivo_fora === "descartado_na_conferencia");
  const soma = (d: "entrada" | "saida") => fora.filter((l) => l.direcao === d).reduce((t, l) => t + l.valor_cents, 0);
  return { linhas: fora.length, valor: fora.reduce((t, l) => t + l.valor_cents, 0), entradas: soma("entrada"), saidas: soma("saida") };
}

export function calcularAgora(v: Visao): Agora {
  const mes = v.hoje.slice(0, 7);
  const pMes = { de: `${mes}-01`, ate: v.hoje, rotulo: rotuloDoMes(mes) };
  const doMes = v.extrato.filter((l) => noPeriodo(l, pMes));
  const anoPassado = `${Number(mes.slice(0, 4)) - 1}${mes.slice(4)}`;

  const aReceber = { registrado: 0, deducao: 0, itens: 0, vencido_antes: 0 };
  for (const a of v.a_receber) {
    const r = restante(a);
    if (a.vencimento && a.vencimento < pMes.de) {
      if (a.tipo_de_informacao === "registrado") aReceber.vencido_antes += r;
      continue;
    }
    if (dataDoItem(a).slice(0, 7) !== mes) continue;
    aReceber.itens++;
    if (a.tipo_de_informacao === "registrado") aReceber.registrado += r;
    else aReceber.deducao += r;
  }

  const naoConferidas = doMes.filter((l) => l.na_soma && l.conferencia.situacao === "nao_conferido");
  const aguardando = doMes.filter((l) => l.na_soma && l.conferencia.situacao === "aguardando");
  const aosSocios = doMes.filter((l) => l.na_soma && ehDistribuicao(l));
  return {
    hoje: totais(v.extrato.filter((l) => l.data_no_caixa === v.hoje)),
    mes: { ...totais(doMes), periodo: pMes },
    mes_passado: comparar(v, mesAnterior(mes), rotuloDoMes(mesAnterior(mes))),
    ano_passado: anoPassado >= v.parametros.janela_de.slice(0, 7) ? comparar(v, anoPassado, rotuloDoMes(anoPassado)) : null,
    a_receber_do_mes: aReceber,
    nao_conferidas_do_mes: { linhas: naoConferidas.length, valor: naoConferidas.reduce((t, l) => t + l.valor_cents, 0) },
    aguardando_do_mes: { linhas: aguardando.length, valor: aguardando.reduce((t, l) => t + l.valor_cents, 0) },
    dobras_do_mes: doMes.filter((l) => l.na_soma && l.possivel_dobra_com.length > 0).length,
    obra_do_mes: obraDoMes(v, doMes),
    descartadas_do_mes: descartadas(doMes),
    distribuicao_do_mes: { linhas: aosSocios.length, valor: aosSocios.reduce((t, l) => t + l.valor_cents, 0) },
  };
}

export interface MesAMes {
  mes: string;
  rotulo: string;
  totais: Totais;
  bi: { entradas: number; despesas: number } | null;
}

/** Os meses da janela, do mais novo ao mais velho (até 13). */
export function mesAMes(v: Visao, quantos = 13): MesAMes[] {
  const atual = v.hoje.slice(0, 7);
  const inicio = v.parametros.janela_de.slice(0, 7);
  const out: MesAMes[] = [];
  for (let i = 0; i < quantos; i++) {
    const mes = mesAnterior(atual, i);
    if (mes < inicio) break;
    const bi = v.resumo_mensal.find((x) => x.mes === mes);
    out.push({
      mes,
      rotulo: rotuloDoMes(mes),
      totais: totaisDoPeriodo(v, { de: `${mes}-01`, ate: i === 0 ? v.hoje : fimDoMes(mes) }),
      bi: bi ? { entradas: bi.entradas_cents, despesas: bi.despesas_cents } : null,
    });
  }
  return out;
}

// ————————————————————————————————————————— períodos das telas

export const PERIODOS = {
  hoje: "Hoje",
  "7d": "Últimos 7 dias",
  mes: "Este mês",
  "mes-passado": "Mês passado",
  "3m": "3 meses",
  "12m": "12 meses",
  tudo: "Tudo",
} as const;
export type ChaveDoPeriodo = keyof typeof PERIODOS;

export function ehPeriodo(x: unknown): x is ChaveDoPeriodo {
  return typeof x === "string" && Object.hasOwn(PERIODOS, x);
}

function menosDias(dia: string, n: number): string {
  return new Date(Date.parse(`${dia}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}

/** "tudo" vai até o fim das previstas (parcelas do cartão, obra) — o resto para em hoje. */
export function periodoDe(v: Visao, chave: ChaveDoPeriodo): Periodo {
  const mes = v.hoje.slice(0, 7);
  const rotulo = PERIODOS[chave];
  switch (chave) {
    case "hoje":
      return { de: v.hoje, ate: v.hoje, rotulo };
    case "7d":
      return { de: menosDias(v.hoje, 6), ate: v.hoje, rotulo };
    case "mes":
      return { de: `${mes}-01`, ate: v.hoje, rotulo: `${rotulo} (${rotuloDoMes(mes)})` };
    case "mes-passado": {
      const m = mesAnterior(mes);
      return { de: `${m}-01`, ate: fimDoMes(m), rotulo: `${rotulo} (${rotuloDoMes(m)})` };
    }
    case "3m":
      return { de: `${mesAnterior(mes, 2)}-01`, ate: v.hoje, rotulo: `${rotulo} (${rotuloDoMes(mesAnterior(mes, 2))} a ${rotuloDoMes(mes)})` };
    case "12m":
      return { de: `${mesAnterior(mes, 11)}-01`, ate: v.hoje, rotulo: `${rotulo} (${rotuloDoMes(mesAnterior(mes, 11))} a ${rotuloDoMes(mes)})` };
    case "tudo": {
      const ultimo = v.extrato.reduce((m, l) => (l.data_no_caixa > m ? l.data_no_caixa : m), v.hoje);
      return { de: "0000-01-01", ate: ultimo, rotulo };
    }
  }
}

// ————————————————————————————————————————— extrato: busca e filtros

export interface FiltrosDoExtrato {
  q: string;
  periodo: ChaveDoPeriodo | "livre";
  de: string;
  ate: string;
  fonte: FonteDaLinha | "";
  direcao: "entrada" | "saida" | "";
  categoria: string;
  cliente: string;
  advogado: string;
  area: string;
  conferencia: SituacaoDaConferencia | "";
  soma: "na_soma" | "fora" | "";
  dobra: boolean;
  /** Distribuição aos sócios: "so" = só ela; "sem" = tudo menos ela (o que soma o Saiu). */
  distribuicao: "so" | "sem" | "";
  /** 2.3.0, só nas linhas do grupo. */
  confianca: ConfiancaDoGrupo | "";
  lido_por: LidoPor | "";
  mostrar: number;
}

const FONTES: FonteDaLinha[] = ["mercado_pago", "pluggy_conta", "pluggy_cartao", "planilha_entradas", "planilha_saidas", "planilha_obra", "grupo_financeiro"];
const CONFIANCAS: ConfiancaDoGrupo[] = ["alta", "media", "baixa"];
const LIDOS_POR: LidoPor[] = ["texto", "ia", "texto_e_ia", "nenhum"];
const CONFERENCIAS: SituacaoDaConferencia[] = ["conferido", "nao_conferido", "aguardando", "descartado"];
const DATA = /^\d{4}-\d{2}-\d{2}$/;
export const PASSO_DO_EXTRATO = 100;

type Params = Record<string, string | string[] | undefined>;
const um = (p: Params, k: string): string => {
  const x = p[k];
  return (Array.isArray(x) ? x[0] : x)?.trim().slice(0, 120) ?? "";
};

export function lerFiltros(v: Visao, p: Params): FiltrosDoExtrato {
  const de = um(p, "de");
  const ate = um(p, "ate");
  const chave = um(p, "periodo");
  // Período escolhido vence as datas livres (o formulário reenvia de/ate escondidos quando a pessoa troca o período).
  const livre = !ehPeriodo(chave) && (DATA.test(de) || DATA.test(ate));
  const periodo: ChaveDoPeriodo | "livre" = livre ? "livre" : ehPeriodo(chave) ? chave : "mes";
  const faixa = periodo === "livre" ? null : periodoDe(v, periodo);
  const fonte = um(p, "fonte");
  const direcao = um(p, "direcao");
  const conferencia = um(p, "conferencia");
  const soma = um(p, "soma");
  const confianca = um(p, "confianca");
  const lidoPor = um(p, "lido_por");
  const distribuicao = um(p, "distribuicao");
  const mostrar = Number.parseInt(um(p, "mostrar"), 10);
  return {
    q: um(p, "q"),
    periodo,
    de: faixa ? faixa.de : DATA.test(de) ? de : "0000-01-01",
    ate: faixa ? faixa.ate : DATA.test(ate) ? ate : "9999-12-31",
    fonte: (FONTES as string[]).includes(fonte) ? (fonte as FonteDaLinha) : "",
    direcao: direcao === "entrada" || direcao === "saida" ? direcao : "",
    categoria: um(p, "categoria"),
    cliente: um(p, "cliente"),
    advogado: um(p, "advogado"),
    area: um(p, "area"),
    conferencia: (CONFERENCIAS as string[]).includes(conferencia) ? (conferencia as SituacaoDaConferencia) : "",
    soma: soma === "na_soma" || soma === "fora" ? soma : "",
    dobra: um(p, "dobra") === "1",
    distribuicao: distribuicao === "so" || distribuicao === "sem" ? distribuicao : "",
    confianca: (CONFIANCAS as string[]).includes(confianca) ? (confianca as ConfiancaDoGrupo) : "",
    lido_por: (LIDOS_POR as string[]).includes(lidoPor) ? (lidoPor as LidoPor) : "",
    mostrar: Number.isFinite(mostrar) && mostrar > 0 ? Math.min(mostrar, 100_000) : PASSO_DO_EXTRATO,
  };
}

/** Minúsculas e sem acento, para a busca achar "Jose" em "José". */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function nomeDaCategoria(l: LinhaDoExtrato): string | null {
  const c = l.categoria?.conta ?? l.categoria?.plano;
  return c ? limparNome(c) : null;
}

function textoDaLinha(l: LinhaDoExtrato): string {
  const reais = (l.valor_cents / 100).toFixed(2);
  return normalizar(
    [
      l.descricao,
      l.pessoa?.nome,
      l.banco,
      l.categoria?.conta,
      l.categoria?.plano,
      l.caso?.area,
      l.caso?.advogado,
      l.caso?.captacao,
      l.caso?.origem,
      reais,
      reais.replace(".", ","),
      l.id,
    ]
      .filter(Boolean)
      .join(" | "),
  );
}

export function filtrarExtrato(v: Visao, f: FiltrosDoExtrato): LinhaDoExtrato[] {
  return filtrarLinhas(v.extrato, f);
}

/** A regra dos filtros do Extrato, sobre qualquer lista (no servidor, ou no aparelho com as linhas do período). */
export function filtrarLinhas(linhas: LinhaDoExtrato[], f: FiltrosDoExtrato): LinhaDoExtrato[] {
  const termos = normalizar(f.q).split(/\s+/).filter(Boolean);
  const cliente = normalizar(f.cliente);
  return linhas.filter((l) => {
    if (!noPeriodo(l, f)) return false;
    if (f.fonte && l.fonte !== f.fonte) return false;
    if (f.direcao && l.direcao !== f.direcao) return false;
    if (f.conferencia && l.conferencia.situacao !== f.conferencia) return false;
    if (f.soma === "na_soma" && !l.na_soma) return false;
    if (f.soma === "fora" && l.na_soma) return false;
    if (f.dobra && l.possivel_dobra_com.length === 0) return false;
    if (f.distribuicao === "so" && !ehDistribuicao(l)) return false;
    if (f.distribuicao === "sem" && ehDistribuicao(l)) return false;
    if (f.confianca && l.grupo?.confianca !== f.confianca) return false;
    if (f.lido_por && l.grupo?.lido_por !== f.lido_por) return false;
    if (f.categoria && nomeDaCategoria(l) !== f.categoria && l.categoria?.tipo_de_entrada !== f.categoria) return false;
    if (f.advogado && (l.caso?.advogado ?? "") !== f.advogado) return false;
    if (f.area && (l.caso?.area ?? "") !== f.area) return false;
    if (cliente && l.pessoa?.cliente_id !== f.cliente && !normalizar(l.pessoa?.nome ?? "").includes(cliente)) return false;
    if (termos.length > 0) {
      const t = textoDaLinha(l);
      if (!termos.every((x) => t.includes(x))) return false;
    }
    return true;
  });
}

/** Valores distintos de um campo, para os seletores dos filtros. */
export function opcoes(v: Visao, campo: (l: LinhaDoExtrato) => string | null | undefined): string[] {
  const s = new Set<string>();
  for (const l of v.extrato) {
    const x = campo(l);
    if (x) s.add(x);
  }
  return [...s].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

// ————————————————————————————————————————— agrupamentos (Entradas, Saídas)

export interface Grupo {
  chave: string;
  nome: string;
  /** Linha "Sem …": o dinheiro que não tem esse dado. */
  sem: boolean;
  total: number;
  linhas: number;
  parte: number;
}

export function agrupar(
  linhas: LinhaDoExtrato[],
  chave: (l: LinhaDoExtrato) => string | null | undefined,
  rotuloSem: string,
  nome: (k: string) => string = (k) => k,
): Grupo[] {
  const m = new Map<string, { total: number; linhas: number }>();
  let total = 0;
  for (const l of linhas) {
    const k = chave(l) || "";
    const g = m.get(k) ?? { total: 0, linhas: 0 };
    g.total += l.valor_cents;
    g.linhas++;
    m.set(k, g);
    total += l.valor_cents;
  }
  return [...m.entries()]
    .map(([k, g]) => ({ chave: k, nome: k ? nome(k) : rotuloSem, sem: !k, total: g.total, linhas: g.linhas, parte: total ? g.total / total : 0 }))
    .sort((a, b) => Number(a.sem) - Number(b.sem) || b.total - a.total);
}

/** Entradas que contam: na soma e dentro do período. */
export function entradasDoPeriodo(v: Visao, p: { de: string; ate: string }): LinhaDoExtrato[] {
  return v.extrato.filter((l) => l.na_soma && l.direcao === "entrada" && noPeriodo(l, p));
}

/** Saídas que contam como DESPESA: na soma, no período, sem a distribuição aos sócios. */
export function saidasDoPeriodo(v: Visao, p: { de: string; ate: string }): LinhaDoExtrato[] {
  return v.extrato.filter((l) => l.na_soma && l.direcao === "saida" && !ehDistribuicao(l) && noPeriodo(l, p));
}

/** A distribuição aos sócios do período (na soma: o banco, ou a planilha quando o banco não tem). */
export function distribuicaoDoPeriodo(v: Visao, p: { de: string; ate: string }): LinhaDoExtrato[] {
  return v.extrato.filter((l) => l.na_soma && ehDistribuicao(l) && noPeriodo(l, p));
}

export const TIPO_DE_ENTRADA: Record<TipoDeEntrada, string> = {
  consulta: "Consulta",
  contrato_inicial: "Contrato (valor inicial)",
  parcela: "Parcela",
  exito: "Êxito",
  mensal: "Mensalidade",
  alfa: "ALFA",
  sucumbencia: "Sucumbência",
  parceria: "Parceria",
  financeira: "Financeira (rendimento)",
  outra: "Outra",
};

export interface CategoriaQueSubiu {
  nome: string;
  no_mes: number;
  media_anteriores: number;
  diferenca: number;
}

/**
 * Saídas por categoria: o mês atual contra a média dos 3 meses anteriores (meses inteiros). "Subiu" = 20% acima
 * da média e pelo menos R$ 100 a mais. O mês atual ainda está correndo: a comparação é do mês até hoje.
 */
export function categoriasQueSubiram(v: Visao): CategoriaQueSubiu[] {
  const mes = v.hoje.slice(0, 7);
  const ant = { de: `${mesAnterior(mes, 3)}-01`, ate: fimDoMes(mesAnterior(mes)) };
  const atual = agrupar(saidasDoPeriodo(v, { de: `${mes}-01`, ate: v.hoje }), nomeDaCategoria, "Sem categoria");
  const antes = new Map(agrupar(saidasDoPeriodo(v, ant), nomeDaCategoria, "Sem categoria").map((g) => [g.nome, g.total]));
  return atual
    .filter((g) => !g.sem)
    .map((g) => {
      const media = Math.round((antes.get(g.nome) ?? 0) / 3);
      return { nome: g.nome, no_mes: g.total, media_anteriores: media, diferenca: g.total - media };
    })
    .filter((c) => c.no_mes > c.media_anteriores * 1.2 && c.diferenca >= 10_000)
    .sort((a, b) => b.diferenca - a.diferenca);
}

// ————————————————————————————————————————— por sócio (contrato 2.1.0)

/** Os sócios quando o retrato traz `atribuicao` mas não a lista (`por_socio` null: as somas do coletor não bateram). */
export const SOCIOS_PADRAO = ["Marcos", "Diego", "Tiago"];
export const SEM_SOCIO = "Sem sócio identificado";
const BASE_DE_CLIENTES = "Base de Clientes";
const OUTROS = "Outros (não sócio)";

export type GrupoDoSocio = "socio" | "base_de_clientes" | "outros" | "sem_socio";

export interface ContaDoSocio {
  cents: number;
  pagamentos: number;
}

export interface LinhaDoSocio {
  nome: string;
  grupo: GrupoDoSocio;
  /** (a) Pelo advogado responsável do caso ligado à entrada. */
  pelo_advogado: ContaDoSocio;
  /** (b) Por quem fechou o contrato (captação da planilha, do caso ou o ganho registrado no hub). */
  por_quem_fechou: ContaDoSocio;
}

export interface PorSocio {
  linhas: LinhaDoSocio[];
  total: ContaDoSocio;
  /** Parte do valor (0 a 1) que cai num sócio, em cada conta. O resto é "Sem sócio", Base de Clientes ou Outros. */
  atribuido: { pelo_advogado: number; por_quem_fechou: number };
  /** De onde veio "quem fechou", em número de entradas. */
  quem_fechou_de: Record<string, number>;
}

/** Algum retrato 2.1 ou mais novo: as entradas trazem `atribuicao`. */
export function temAtribuicao(v: Visao): boolean {
  return v.extrato.some((l) => l.atribuicao !== null);
}

export function sociosDa(v: Visao): string[] {
  return v.socios && v.socios.length > 0 ? v.socios : SOCIOS_PADRAO;
}

function linhaDoNome(nome: string | null, socios: string[]): { nome: string; grupo: GrupoDoSocio } {
  if (nome && socios.includes(nome)) return { nome, grupo: "socio" };
  if (nome === BASE_DE_CLIENTES) return { nome, grupo: "base_de_clientes" };
  if (nome) return { nome: OUTROS, grupo: "outros" };
  return { nome: SEM_SOCIO, grupo: "sem_socio" };
}

/**
 * As entradas (na soma) por sócio, pelas duas contas lado a lado. Cada conta soma o total das entradas:
 * sócios, Base de Clientes e Outros (só quando têm dinheiro) e "Sem sócio identificado".
 */
export function porSocio(entradas: LinhaDoExtrato[], socios: string[]): PorSocio {
  const zero = () => ({ cents: 0, pagamentos: 0 });
  const ordem: { nome: string; grupo: GrupoDoSocio }[] = [
    ...socios.map((nome) => ({ nome, grupo: "socio" as const })),
    { nome: BASE_DE_CLIENTES, grupo: "base_de_clientes" },
    { nome: OUTROS, grupo: "outros" },
    { nome: SEM_SOCIO, grupo: "sem_socio" },
  ];
  const m = new Map<string, LinhaDoSocio>(ordem.map((o) => [o.nome, { ...o, pelo_advogado: zero(), por_quem_fechou: zero() }]));
  const somar = (c: ContaDoSocio, l: LinhaDoExtrato) => {
    c.cents += l.valor_cents;
    c.pagamentos++;
  };
  const total = zero();
  const quem_fechou_de: Record<string, number> = {};
  for (const l of entradas) {
    somar(total, l);
    somar(m.get(linhaDoNome(l.atribuicao?.advogado ?? null, socios).nome)!.pelo_advogado, l);
    somar(m.get(linhaDoNome(l.atribuicao?.quem_fechou ?? null, socios).nome)!.por_quem_fechou, l);
    const de = l.atribuicao?.quem_fechou_de;
    if (de) quem_fechou_de[de] = (quem_fechou_de[de] ?? 0) + 1;
  }
  const linhas = [...m.values()].filter((x) => x.grupo === "socio" || x.grupo === "sem_socio" || x.pelo_advogado.pagamentos > 0 || x.por_quem_fechou.pagamentos > 0);
  const dosSocios = (conta: "pelo_advogado" | "por_quem_fechou") =>
    total.cents > 0 ? linhas.filter((x) => x.grupo === "socio").reduce((t, x) => t + x[conta].cents, 0) / total.cents : 0;
  return { linhas, total, atribuido: { pelo_advogado: dosSocios("pelo_advogado"), por_quem_fechou: dosSocios("por_quem_fechou") }, quem_fechou_de };
}

/** Os meses da janela por sócio, do mais novo ao mais velho (o mês atual vai até hoje). */
export function porSocioMesAMes(v: Visao, quantos = 13): { mes: string; p: PorSocio }[] {
  const socios = sociosDa(v);
  return mesAMes(v, quantos).map((m, i) => ({
    mes: m.mes,
    p: porSocio(entradasDoPeriodo(v, { de: `${m.mes}-01`, ate: i === 0 ? v.hoje : fimDoMes(m.mes) }), socios),
  }));
}
