import { diaNoEscritorio, mesAnterior, mesPorExtenso } from "@/lib/caixa";
import { agrupar, entradasDoPeriodo, fimDoMes, mesAMes, TIPO_DE_ENTRADA, type Grupo } from "./contas";
import { DO_BANCO } from "./regua-da-planilha";
import type { Data, Instante, LinhaDoExtrato, Visao } from "./tipos";

/**
 * PAINEL DE BORDO (versão 2 da Agora, escolhida em 18/11/2026). Nada de conta nova: tudo sai das somas de
 * sempre (totais(), mesAMes(), entradasDoPeriodo()). Aqui só se monta o que os cartões e os gráficos desenham.
 * Dinheiro em centavos.
 */

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2026-11" → "nov"; em janeiro, ou quando o ano não é o de referência, "nov/25". */
export function mesCurto(mes: string, anoDeReferencia: string): string {
  const [a, m] = mes.split("-") as [string, string];
  const nome = MESES_CURTOS[Number(m) - 1]!;
  return a === anoDeReferencia ? nome : `${nome}/${a.slice(2)}`;
}

export interface PontoDoMes {
  mes: string;
  rotulo: string;
  entrou: number;
  /** Só despesa: a distribuição aos sócios fica de fora. */
  despesas: number;
  /** Distribuição aos sócios, à parte (barra listrada). */
  distribuicao: number;
  resultado: number;
  /** O mês atual, que vai só até hoje. */
  parcial: boolean;
}

/** Os meses da janela, do mais VELHO ao mais novo (a ordem dos gráficos). */
export function serieDosMeses(v: Visao, quantos = 13): PontoDoMes[] {
  const ano = v.hoje.slice(0, 4);
  return mesAMes(v, quantos)
    .map((m, i) => ({
      mes: m.mes,
      rotulo: mesCurto(m.mes, ano),
      entrou: m.totais.entradas,
      despesas: m.totais.saidas,
      distribuicao: m.totais.distribuicao,
      resultado: m.totais.resultado,
      parcial: i === 0,
    }))
    .reverse();
}

const diasDoMes = (mes: string) => Number(fimDoMes(mes).slice(8, 10));
const soma = (ls: LinhaDoExtrato[]) => ls.reduce((t, l) => t + l.valor_cents, 0);

/** Entrou por dia neste mês (até hoje) contra o mês passado inteiro. variacao = 0,12 é 12% a mais. */
export function ritmoContraMesPassado(v: Visao): { variacao: number | null; mes_passado: string } {
  const mes = v.hoje.slice(0, 7);
  const passado = mesAnterior(mes);
  const dia = Number(v.hoje.slice(8, 10));
  const agora = soma(entradasDoPeriodo(v, { de: `${mes}-01`, ate: v.hoje })) / dia;
  const antes = soma(entradasDoPeriodo(v, { de: `${passado}-01`, ate: fimDoMes(passado) })) / diasDoMes(passado);
  const coberto = `${passado}-01` >= v.parametros.janela_de;
  return { variacao: coberto && antes > 0 ? agora / antes - 1 : null, mes_passado: passado };
}

export interface DiaDoMes {
  dia: number;
  entrou: number;
  /** Acumulado do mês até este dia; null depois de hoje. */
  acumulado: number | null;
}

export interface RecebimentosDoMes {
  mes: string;
  dias: DiaDoMes[];
  dia_de_hoje: number;
  dias_no_mes: number;
  total: number;
  /** "No ritmo de hoje, fecha perto de…": total ÷ dias passados × dias do mês. null nos 2 primeiros dias. */
  projecao: number | null;
}

export function recebimentosDoMes(v: Visao): RecebimentosDoMes {
  const mes = v.hoje.slice(0, 7);
  const hoje = Number(v.hoje.slice(8, 10));
  const n = diasDoMes(mes);
  const porDia = new Array<number>(n + 1).fill(0);
  for (const l of entradasDoPeriodo(v, { de: `${mes}-01`, ate: v.hoje })) porDia[Number(l.data_no_caixa.slice(8, 10))]! += l.valor_cents;
  let acc = 0;
  const dias: DiaDoMes[] = [];
  for (let d = 1; d <= n; d++) {
    if (d <= hoje) acc += porDia[d]!;
    dias.push({ dia: d, entrou: d <= hoje ? porDia[d]! : 0, acumulado: d <= hoje ? acc : null });
  }
  return { mes, dias, dia_de_hoje: hoje, dias_no_mes: n, total: acc, projecao: hoje >= 3 ? Math.round((acc / hoje) * n) : null };
}

export interface MetaDoMes {
  meta: number;
  feito: number;
  /** feito ÷ meta (pode passar de 1). */
  parte: number;
  /** Onde o calendário diz que devia estar hoje: dia de hoje ÷ dias do mês. */
  esperado: number;
  falta: number;
  dias_restantes: number;
  /** Quanto por dia, nos dias que faltam (hoje conta, se for o último). */
  por_dia: number;
  batida: boolean;
}

export function metaDoMes(v: Visao, meta: number | null): MetaDoMes | null {
  if (meta === null || meta <= 0) return null;
  const r = recebimentosDoMes(v);
  const falta = Math.max(0, meta - r.total);
  const restantes = r.dias_no_mes - r.dia_de_hoje;
  return {
    meta,
    feito: r.total,
    parte: r.total / meta,
    esperado: r.dia_de_hoje / r.dias_no_mes,
    falta,
    dias_restantes: restantes,
    por_dia: falta === 0 ? 0 : Math.ceil(falta / Math.max(1, restantes)),
    batida: falta === 0,
  };
}

/** 2.7.0: o que cai num mês, pelo dia da liberação. */
export interface MesDaLiberacao {
  mes: string;
  /** O mês de hoje ("Cai ainda em novembro"). */
  ainda_neste_mes: boolean;
  vendas: number;
  /** Líquido (o que cai na conta), em centavos. */
  valor: number;
  /** Primeiro e último dia de liberação do mês. */
  de: Data;
  ate: Data;
}

export interface JaVendido {
  /** O "a liberar" que a API do Mercado Pago informa (contrato 2.4.0). null = o retrato não traz ou a leitura falhou. */
  a_liberar: number | null;
  lido_em: Instante | null;
  falha: string | null;
  /** Pagamentos do mês ainda pendentes no Mercado Pago (sem líquido: o valor é o bruto). */
  pendentes: { linhas: number; valor: number };
  /** O ano de hoje (o mês de outro ano leva o ano no rótulo). */
  ano: string;
  /** 2.7.0: o retrato traz o dia da liberação (liberado_em). false = retrato antigo: só o total. */
  com_data: boolean;
  /** O que o hub conhece, pelo mês em que o Mercado Pago libera (depois de hoje). Vazio sem o 2.7.0. */
  por_mes: MesDaLiberacao[];
  soma_dos_meses: number;
  /** O total do saldo foi lido (o a_liberar é o oficial do Mercado Pago). false = só os meses, sem conferir. */
  conferido: boolean;
  /** a_liberar − soma dos meses, quando passa de R$ 1: "a liberar sem data conhecida". null = não há. */
  sem_data: number | null;
  /** Os meses somam mais que o saldo (mais de R$ 1): quanto a mais. null = não. */
  a_mais: number | null;
}

/** Até R$ 1 de diferença entre o saldo e os meses é arredondamento, não "sem data". */
const FOLGA_DO_SALDO = 100;
/** O que não cai na conta: devolvida pelo banco ou descartada por gente na conferência. */
const NAO_CAI: ReadonlySet<string> = new Set(["removida_pelo_banco", "descartado_na_conferencia"]);

/** 2.7.0 em diante (o coletor v19 com JA_VENDIDO_NO_PAINEL=1), ou alguma linha já com o campo. */
function trazLiberacao(v: Visao): boolean {
  const m = /^2\.(\d+)\./.exec(v.versao);
  if (m && Number(m[1]) >= 7) return true;
  return v.extrato.some((l) => l.liberado_em !== undefined);
}

/**
 * "Já vendido, cai depois". O total é o "a liberar" do saldo do Mercado Pago (2.4.0, a fonte oficial). Com o 2.7.0
 * (coletor v19), o detalhe por MÊS da liberação (ENVIO-DO-RETRATO.md, "PROPOSTA 2.7.0"): entradas do Mercado Pago com
 * `liberado_em`, fora as devolvidas pelo banco e as descartadas por gente, dia da liberação no fuso do escritório
 * DEPOIS de hoje, somadas pelo líquido. A diferença para o saldo é "sem data conhecida" (venda que o hub ainda não leu,
 * pendente, disputa): nunca espalhada pelos meses.
 */
export function jaVendido(v: Visao): JaVendido {
  const mes = v.hoje.slice(0, 7);
  const s = v.saldo_do_mercado_pago ?? null;
  const pend = v.extrato.filter((l) => l.fonte === "mercado_pago" && l.direcao === "entrada" && l.situacao === "pendente" && l.data_no_caixa.slice(0, 7) === mes);
  const a_liberar = s?.a_liberar_cents ?? null;
  const com_data = trazLiberacao(v);
  const meses = new Map<string, MesDaLiberacao>();
  if (com_data) {
    for (const l of v.extrato) {
      if (l.fonte !== "mercado_pago" || l.direcao !== "entrada" || !l.liberado_em) continue;
      if (l.motivo_fora && NAO_CAI.has(l.motivo_fora)) continue;
      if (Number.isNaN(Date.parse(l.liberado_em))) continue;
      const dia = diaNoEscritorio(l.liberado_em);
      if (dia <= v.hoje) continue;
      const k = dia.slice(0, 7);
      const m = meses.get(k) ?? { mes: k, ainda_neste_mes: k === mes, vendas: 0, valor: 0, de: dia, ate: dia };
      m.vendas++;
      m.valor += l.valor_cents;
      if (dia < m.de) m.de = dia;
      if (dia > m.ate) m.ate = dia;
      meses.set(k, m);
    }
  }
  const por_mes = [...meses.values()].sort((a, b) => a.mes.localeCompare(b.mes));
  const soma_dos_meses = por_mes.reduce((t, m) => t + m.valor, 0);
  const diferenca = com_data && a_liberar !== null ? a_liberar - soma_dos_meses : null;
  return {
    a_liberar,
    lido_em: s?.lido_em ?? null,
    falha: s?.falha_na_leitura ?? null,
    pendentes: { linhas: pend.length, valor: soma(pend) },
    ano: v.hoje.slice(0, 4),
    com_data,
    por_mes,
    soma_dos_meses,
    conferido: a_liberar !== null,
    sem_data: diferenca !== null && diferenca > FOLGA_DO_SALDO ? diferenca : null,
    a_mais: diferenca !== null && diferenca < -FOLGA_DO_SALDO ? -diferenca : null,
  };
}

export interface PorTipo {
  mes: string;
  nome_do_mes: string;
  grupos: Grupo[];
  /** O mês atual tinha menos da metade com tipo (a planilha ainda não lançou): mostra o mês passado. */
  trocou_de_mes: boolean;
}

const SEM_TIPO = "Sem tipo";

function tiposDoMes(v: Visao, mes: string): Grupo[] {
  const ate = mes === v.hoje.slice(0, 7) ? v.hoje : fimDoMes(mes);
  return agrupar(entradasDoPeriodo(v, { de: `${mes}-01`, ate }), (l) => l.categoria?.tipo_de_entrada, SEM_TIPO, (k) => TIPO_DE_ENTRADA[k as keyof typeof TIPO_DE_ENTRADA] ?? k);
}

/** "De onde veio o dinheiro", por tipo de entrada (consulta, parcela, êxito…). O tipo vem da planilha. */
export function deOndeVeioPorTipo(v: Visao): PorTipo {
  const mes = v.hoje.slice(0, 7);
  const atual = tiposDoMes(v, mes);
  const comTipo = atual.filter((g) => !g.sem).reduce((t, g) => t + g.parte, 0);
  const passado = mesAnterior(mes);
  if (comTipo < 0.5 && `${passado}-01` >= v.parametros.janela_de) {
    const antes = tiposDoMes(v, passado);
    if (antes.some((g) => !g.sem)) return { mes: passado, nome_do_mes: mesPorExtenso(passado), grupos: antes, trocou_de_mes: true };
  }
  return { mes, nome_do_mes: mesPorExtenso(mes), grupos: atual, trocou_de_mes: false };
}

/**
 * As últimas movimentações do dinheiro que passou pelo banco (Mercado Pago e Pluggy), na soma, a mais nova primeiro.
 * A planilha e o que fica fora da soma estão no Extrato. No modo "só o grupo", as linhas do grupo.
 */
export function ultimasMovimentacoes(v: Visao, n = 6): LinhaDoExtrato[] {
  const doBanco = v.modo === "grupo" ? (l: LinhaDoExtrato) => l.fonte === "grupo_financeiro" : (l: LinhaDoExtrato) => DO_BANCO.has(l.fonte);
  return v.extrato
    .filter((l) => l.na_soma && doBanco(l) && l.data_no_caixa <= v.hoje)
    .sort((a, b) => b.data_no_caixa.localeCompare(a.data_no_caixa) || (b.ocorrido_em ?? "").localeCompare(a.ocorrido_em ?? "") || b.valor_cents - a.valor_cents)
    .slice(0, n);
}
