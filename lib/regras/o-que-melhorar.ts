/**
 * "O que melhorar" — indicadores de um escritório pequeno e alertas, cada um com
 * UMA frase do que fazer.
 */
import {
  dataNoFuso, dataValida, ddmm, diasEntre, ehDiaUtil, horasEntre, mesAnterior, mesDe, nomeDoMes, somarDias,
} from "./datas";
import { emAberto, plural, porcento, reais } from "./dinheiro";
import { PARAMETROS_PADRAO, type Parametros } from "./parametros";
import { cobravel, hojeDe, quemCobrar, type OpcoesDasRegras } from "./quem-cobrar";
import type {
  Alerta, AvisoAberto, Cobranca, DataISO, Despesa, EntradaDasRegras, Fonte, Gravidade, Indicador, Movimento,
  OQueMelhorar, Recebivel, Situacao,
} from "./tipos";

const SEM_CATEGORIA = "Sem categoria";
const SEM_AREA = "Sem área";
/** Só dívida REGISTRADA entra em indicador; cruzamento (provável/palpite) não. */
const certo = (r: Recebivel) => (r.confianca ?? "certo") === "certo";

function situacaoPorLimite(v: number, atencaoAcima: number, ruimAcima: number): Situacao {
  if (v > ruimAcima) return "ruim";
  if (v > atencaoAcima) return "atencao";
  return "bom";
}

// ------------------------------------------------------------- indicadores

export function inadimplencia(e: EntradaDasRegras, hoje: DataISO, p: Parametros): Indicador {
  const inicio = somarDias(hoje, -p.inadimplencia.janela_dias);
  let base = 0;
  let aberto = 0;
  for (const r of e.recebiveis) {
    if (r.cancelado || !certo(r) || r.vencimento_estimado || !dataValida(r.vencimento)) continue;
    if (r.vencimento <= inicio || r.vencimento >= hoje) continue; // venceu dentro da janela, antes de hoje
    base += r.valor_centavos;
    aberto += emAberto(r.valor_centavos, r.pago_centavos);
  }
  const titulo = "Inadimplência (90 dias)";
  if (base === 0) {
    return {
      id: "inadimplencia", titulo, valor: null, unidade: "percentual", valor_texto: "—", situacao: "sem_dados",
      frase: "Lance as parcelas com a data de vencimento para medir quanto atrasa.",
    };
  }
  const pct = Math.round((aberto / base) * 1000) / 10;
  const sit = situacaoPorLimite(pct, p.inadimplencia.atencao_acima, p.inadimplencia.ruim_acima);
  const frase =
    sit === "bom"
      ? `Mantenha a régua: só ${reais(aberto)} de ${reais(base)} que venceram nos últimos 90 dias seguem em aberto.`
      : `Cobre primeiro os valores maiores e mais atrasados, porque ${reais(aberto)} de ${reais(base)} que venceram nos últimos 90 dias não entraram.`;
  return { id: "inadimplencia", titulo, valor: pct, unidade: "percentual", valor_texto: porcento(pct), situacao: sit, frase };
}

export function prazoMedio(e: EntradaDasRegras, hoje: DataISO, p: Parametros): Indicador {
  const inicio = somarDias(hoje, -p.prazo_medio.janela_dias);
  let peso = 0;
  let soma = 0;
  let n = 0;
  for (const r of e.recebiveis) {
    if (r.cancelado || !certo(r) || r.vencimento_estimado || !dataValida(r.pago_em) || !dataValida(r.vencimento)) continue;
    if (r.pago_em < inicio || r.pago_em > hoje) continue;
    if (emAberto(r.valor_centavos, r.pago_centavos) > 0) continue; // só quitados
    soma += diasEntre(r.vencimento, r.pago_em) * r.valor_centavos;
    peso += r.valor_centavos;
    n++;
  }
  const titulo = "Prazo médio de recebimento";
  if (peso === 0) {
    return {
      id: "prazo_medio_recebimento", titulo, valor: null, unidade: "dias", valor_texto: "—", situacao: "sem_dados",
      frase: "Registre a data em que cada parcela foi paga para medir quantos dias o cliente leva para pagar.",
    };
  }
  const dias = Math.round((soma / peso) * 10) / 10;
  const sit = situacaoPorLimite(dias, p.prazo_medio.atencao_acima, p.prazo_medio.ruim_acima);
  const texto = dias <= 0 ? "no dia ou antes" : `${String(dias).replace(".", ",")} dias após vencer`;
  const frase =
    sit === "bom"
      ? `Continue mandando o lembrete antes do vencimento, porque os clientes pagam em média ${texto}.`
      : `Mande o lembrete 3 dias antes de cada vencimento, porque os clientes estão pagando em média ${texto}.`;
  return {
    id: "prazo_medio_recebimento", titulo, valor: dias, unidade: "dias", valor_texto: texto, situacao: sit, frase,
    detalhe: [{ rotulo: "Pagamentos considerados", valor: n, valor_texto: String(n), quantidade: n }],
  };
}

function vencidoTotal(fila: Cobranca[]): Indicador {
  const vencidos = fila.filter((c) => c.vencido_centavos > 0 && c.confianca === "certo");
  const total = vencidos.reduce((s, c) => s + c.vencido_centavos, 0);
  const aConferir = fila.filter((c) => c.confianca !== "certo").length;
  return {
    id: "vencido_total",
    titulo: "Valor vencido a receber (registrado)",
    valor: total,
    unidade: "centavos",
    valor_texto: reais(total),
    situacao: total === 0 ? "bom" : vencidos.some((c) => c.maior_atraso_dias > 30) ? "ruim" : "atencao",
    frase:
      total === 0
        ? aConferir > 0
          ? `Nenhum vencido registrado, mas confira com o advogado ${aConferir === 1 ? "o cliente" : `os ${aConferir} clientes`} com valor deduzido antes de qualquer cobrança.`
          : "Nenhum valor vencido: mantenha os lembretes antes do vencimento."
        : `Cobre primeiro os maiores e mais atrasados: ${plural(vencidos.length, "cliente deve", "clientes devem")} ${reais(total)} já vencidos.`,
  };
}

function aReceber30(e: EntradaDasRegras, hoje: DataISO): Indicador {
  const fim = somarDias(hoje, 30);
  let total = 0;
  let n = 0;
  for (const r of e.recebiveis) {
    if (!cobravel(r) || !certo(r)) continue;
    const v = r.vencimento as DataISO;
    if (v < hoje || v > fim) continue;
    total += emAberto(r.valor_centavos, r.pago_centavos);
    n++;
  }
  return {
    id: "a_receber_30_dias",
    titulo: "A receber nos próximos 30 dias",
    valor: total,
    unidade: "centavos",
    valor_texto: reais(total),
    situacao: "bom",
    frase:
      n === 0
        ? "Não há parcela registrada para os próximos 30 dias: lance as parcelas futuras com a data de vencimento."
        : n === 1
          ? "Programe o lembrete da parcela 3 dias antes do vencimento."
          : `Programe o lembrete de cada uma das ${n} parcelas 3 dias antes do vencimento.`,
  };
}

interface TicketDaArea { area: string; media: number; n: number }

function ticketsPorArea(e: EntradaDasRegras, de: DataISO, ate: DataISO): Map<string, TicketDaArea> {
  const somas = new Map<string, { soma: number; n: number }>();
  for (const c of e.contratos) {
    if (c.cancelado || !dataValida(c.assinado_em) || !(c.valor_total_centavos > 0)) continue;
    if (c.assinado_em <= de || c.assinado_em > ate) continue;
    const area = c.area?.trim() || SEM_AREA;
    const x = somas.get(area) ?? { soma: 0, n: 0 };
    x.soma += c.valor_total_centavos;
    x.n++;
    somas.set(area, x);
  }
  const out = new Map<string, TicketDaArea>();
  for (const [area, x] of somas) out.set(area, { area, media: Math.round(x.soma / x.n), n: x.n });
  return out;
}

function ticketPorArea(e: EntradaDasRegras, hoje: DataISO, p: Parametros): Indicador {
  const atual = ticketsPorArea(e, somarDias(hoje, -p.ticket.janela_dias), hoje);
  const linhas = [...atual.values()].sort((a, b) => b.media - a.media || a.area.localeCompare(b.area));
  const total = linhas.reduce((s, l) => s + l.media * l.n, 0);
  const n = linhas.reduce((s, l) => s + l.n, 0);
  if (n === 0) {
    return {
      id: "ticket_por_area", titulo: "Ticket médio por área (90 dias)", valor: null, unidade: "centavos",
      valor_texto: "—", situacao: "sem_dados",
      frase: "Preencha a área e o valor do contrato em cada caso ganho para ver qual área traz mais por cliente.",
    };
  }
  const geral = Math.round(total / n);
  const melhor = linhas[0]!;
  return {
    id: "ticket_por_area",
    titulo: "Ticket médio por área (90 dias)",
    valor: geral,
    unidade: "centavos",
    valor_texto: reais(geral),
    situacao: "bom",
    frase: `${melhor.area} tem o maior ticket (${reais(melhor.media)}): use essa área como referência de preço nas próximas propostas.`,
    detalhe: linhas.map((l) => ({ rotulo: l.area, valor: l.media, valor_texto: reais(l.media), quantidade: l.n })),
  };
}

function rascunhosParados(e: EntradaDasRegras, hoje: DataISO, p: Parametros): { ind: Indicador; ids: string[]; total: number } {
  const parados = e.movimentos.filter((m) => {
    if (m.estado !== "rascunho") return false;
    const nasceu = dataValida(m.criado_em) ? m.criado_em : m.data;
    return diasEntre(nasceu, hoje) > p.rascunho_parado_dias;
  });
  const total = parados.reduce((s, m) => s + m.valor_centavos, 0);
  return {
    ids: parados.map((m) => m.id),
    total,
    ind: {
      id: "rascunhos_parados",
      titulo: `Rascunhos parados há mais de ${p.rascunho_parado_dias} dias`,
      valor: parados.length,
      unidade: "quantidade",
      valor_texto: `${parados.length} (${reais(total)})`,
      situacao: parados.length === 0 ? "bom" : parados.length > 10 ? "ruim" : "atencao",
      frase:
        parados.length === 0
          ? "Nenhum rascunho parado: o caixa do hub está em dia."
          : `Confirme ou descarte os ${plural(parados.length, "rascunho", "rascunhos")} para o caixa mostrar o dinheiro certo.`,
    },
  };
}

// ------------------------------------------------------------- alertas

/** Pares de entradas que parecem o MESMO dinheiro contado duas vezes. */
export function possiveisDobras(movs: Movimento[]): [Movimento, Movimento][] {
  const vivos = movs.filter((m) => m.estado !== "descartado" && m.tipo === "entrada");
  const pares: [Movimento, Movimento][] = [];
  const usados = new Set<string>();
  const porId = new Map(vivos.map((m) => [m.id, m]));
  // 1) o que o Dados já marcou (se o par já foi descartado, está resolvido e não aparece)
  for (const m of vivos) {
    if (!m.possivel_dobra_de || usados.has(m.id)) continue;
    const outro = porId.get(m.possivel_dobra_de);
    if (!outro || usados.has(outro.id)) continue;
    pares.push([outro, m]);
    usados.add(m.id).add(outro.id);
  }
  // 2) casamento um a um por (dia, valor): Mercado Pago × Pluggy
  const mp = vivos
    .filter((m) => m.fonte === "mercado_pago" && !usados.has(m.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  const pluggy = vivos
    .filter((m) => m.fonte === "pluggy" && !usados.has(m.id))
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const a of mp) {
    const b = pluggy.find((x) => !usados.has(x.id) && x.data === a.data && x.valor_centavos === a.valor_centavos);
    if (!b) continue;
    pares.push([a, b]);
    usados.add(a.id).add(b.id);
  }
  return pares;
}

/** A planilha (quando vem) é a fonte da despesa por categoria; senão, as saídas do extrato. */
export function fonteDeDespesas(e: EntradaDasRegras): Despesa[] {
  if (e.despesas) return e.despesas;
  return e.movimentos
    .filter((m) => m.tipo === "saida" && m.estado !== "descartado")
    .map((m) => ({ id: m.id, data: m.data, valor_centavos: m.valor_centavos, categoria: m.categoria ?? null }));
}

function despesas(e: EntradaDasRegras, hoje: DataISO, p: Parametros): Alerta[] {
  const mesAtual = mesDe(hoje);
  const ultimoFechado = mesAnterior(mesAtual);
  const k = p.despesa.meses_de_base;
  const baseMeses = Array.from({ length: k }, (_, i) => mesAnterior(ultimoFechado, i + 1));
  const baseAtual = Array.from({ length: k }, (_, i) => mesAnterior(mesAtual, i + 1));

  const porCatMes = new Map<string, Map<string, { total: number; ids: string[] }>>();
  for (const m of fonteDeDespesas(e)) {
    if (!dataValida(m.data)) continue;
    const cat = m.categoria?.trim() || SEM_CATEGORIA;
    const mes = mesDe(m.data);
    const porMes = porCatMes.get(cat) ?? new Map<string, { total: number; ids: string[] }>();
    const x = porMes.get(mes) ?? { total: 0, ids: [] };
    x.total += m.valor_centavos;
    x.ids.push(m.id);
    porMes.set(mes, x);
    porCatMes.set(cat, porMes);
  }

  const media = (porMes: Map<string, { total: number }>, meses: string[]) =>
    meses.reduce((s, mm) => s + (porMes.get(mm)?.total ?? 0), 0) / meses.length;
  const temBase = (porMes: Map<string, { total: number }>, meses: string[]) => meses.some((mm) => porMes.has(mm));

  const out: Alerta[] = [];
  for (const [cat, porMes] of [...porCatMes].sort((a, b) => a[0].localeCompare(b[0]))) {
    // a) último mês fechado contra a média dos K anteriores
    const fechado = porMes.get(ultimoFechado);
    if (fechado && temBase(porMes, baseMeses)) {
      const med = media(porMes, baseMeses);
      const diff = fechado.total - med;
      const pct = med > 0 ? (diff / med) * 100 : Infinity;
      if (diff >= p.despesa.alta_minima_centavos && pct >= p.despesa.alta_percentual) {
        const quanto = Number.isFinite(pct) ? `subiu ${porcento(pct, 0)}` : "apareceu";
        out.push({
          id: `despesa_subiu:${cat}:${ultimoFechado}`,
          tipo: "despesa_subiu",
          gravidade: "atencao",
          titulo: `${cat} ${quanto} em ${nomeDoMes(ultimoFechado)}`,
          frase: `Confira os gastos de ${cat} em ${nomeDoMes(ultimoFechado)} (${reais(fechado.total)} contra média de ${reais(Math.round(med))}) e veja se dá para cortar ou se foi pontual.`,
          valor_centavos: Math.round(diff),
          refs: fechado.ids,
        });
      }
    }
    // b) mês corrente (parcial) já passou da média dos K meses fechados
    const atual = porMes.get(mesAtual);
    if (atual && temBase(porMes, baseAtual)) {
      const med = media(porMes, baseAtual);
      const diff = atual.total - med;
      const pct = med > 0 ? (diff / med) * 100 : Infinity;
      if (diff >= p.despesa.alta_minima_centavos && pct >= p.despesa.alta_percentual) {
        out.push({
          id: `despesa_do_mes_passou:${cat}:${mesAtual}`,
          tipo: "despesa_do_mes_passou",
          gravidade: "atencao",
          titulo: `${cat} já passou da média em ${nomeDoMes(mesAtual)}`,
          frase: `Segure novos gastos de ${cat} até o fim de ${nomeDoMes(mesAtual)}, porque já foram ${reais(atual.total)} contra média mensal de ${reais(Math.round(med))}.`,
          valor_centavos: Math.round(diff),
          refs: atual.ids,
        });
      }
    }
  }
  return out;
}

function diasUteisEntre(a: DataISO, b: DataISO, feriados: ReadonlySet<DataISO>): number {
  let n = 0;
  for (let d = somarDias(a, 1); d <= b; d = somarDias(d, 1)) if (ehDiaUtil(d, feriados)) n++;
  return n;
}

function familiaDaFonte(id: string): string {
  if (id.startsWith("planilha")) return "planilha";
  if (id.startsWith("pluggy")) return "pluggy";
  return id;
}

function fraseDeFonteSemDado(f: Fonte, desde: DataISO): string {
  switch (familiaDaFonte(f.id)) {
    case "planilha":
      return `Lance na planilha oficial os dias que faltam desde ${ddmm(desde)}, para o caixa e a conferência fecharem.`;
    case "pluggy":
      return `Abra o MeuPluggy e renove a conexão do Mercado Pago, porque o extrato não traz nada desde ${ddmm(desde)}.`;
    case "mercado_pago":
      return `Confira se o token do Mercado Pago continua válido, porque não entra recebimento desde ${ddmm(desde)}.`;
    case "zapsign":
      return `Confira se a leitura do ZapSign continua ligada, porque não aparece contrato novo desde ${ddmm(desde)}.`;
    case "lancamentos_hub":
      return `Confirme no hub os rascunhos parados desde ${ddmm(desde)} ou combine com a Júlia que a conferência fica só na planilha.`;
    case "drive_financeiro":
      return `Arquive no Drive (1.Júlia) os comprovantes desde ${ddmm(desde)}, para o painel enxergar as parcelas pagas.`;
    case "grupo_whatsapp":
      return `Confira se os comprovantes do Financeiro continuam chegando ao hub, porque não há nenhum novo desde ${ddmm(desde)}.`;
    default:
      return `Confira a fonte ${f.nome}, porque ela não traz dado novo desde ${ddmm(desde)}.`;
  }
}

/** Aceita 'AAAA-MM-DD' ou instante ISO; devolve o dia no fuso do escritório. */
function dataDoDado(v: string | null | undefined): DataISO | null {
  if (!v) return null;
  if (dataValida(v)) return v;
  try {
    return dataNoFuso(v);
  } catch {
    return null;
  }
}

export function alertasDeFontes(fontes: Fonte[], agora: string, hoje: DataISO, p: Parametros): Alerta[] {
  const out: Alerta[] = [];
  for (const f of fontes) {
    const id = `fonte_parada:${f.id}`;
    const ultimoDado = dataDoDado(f.ultimo_dado);
    const desde = ultimoDado ?? dataDoDado(f.ultima_leitura) ?? hoje;
    const falhou = (): Alerta => ({
      id, tipo: "fonte_parada", gravidade: "critico", titulo: `${f.nome}: a última leitura falhou`,
      frase: `Avise o responsável pelo coletor que a leitura de ${f.nome} está falhando, porque os números dela podem estar velhos.`,
      refs: [f.id],
    });

    // 1) O coletor já calculou a situação: vale mais que o cálculo daqui.
    if (f.situacao) {
      // ok/nao_existe/nao_configurada: nada a fazer agora (a tela Saúde dos dados já mostra a fonte).
      if (f.situacao === "ok" || f.situacao === "nao_existe" || f.situacao === "nao_configurada") continue;
      if (f.situacao === "falhou") {
        out.push(falhou());
      } else {
        out.push({
          id, tipo: "fonte_parada", gravidade: f.situacao === "parada" ? "critico" : "atencao",
          titulo: `${f.nome}: ${f.situacao} desde ${ddmm(desde)}`,
          frase: fraseDeFonteSemDado(f, desde),
          refs: [f.id],
          desde,
        } as AlertaDeFonte);
      }
      continue;
    }

    // 2) Sem situação pronta: calcula.
    if (!f.ultima_leitura) {
      out.push({
        id, tipo: "fonte_parada", gravidade: "critico", titulo: `${f.nome}: nunca foi lida`,
        frase: `Peça ao responsável pelo coletor para ligar a leitura de ${f.nome}, porque o painel ainda não tem nenhum dado dela.`,
        refs: [f.id],
      });
      continue;
    }
    if (f.erro) {
      out.push(falhou());
      continue;
    }
    const cada = f.leitura_a_cada_horas ?? null;
    if (cada && cada > 0) {
      const horas = horasEntre(f.ultima_leitura, agora);
      if (horas > Math.max(2 * cada, cada + 1)) {
        out.push({
          id, tipo: "fonte_parada", gravidade: "atencao",
          titulo: `${f.nome}: sem leitura há ${Math.floor(horas)} h`,
          frase: `Avise o responsável pelo coletor que ${f.nome} não é lida há ${Math.floor(horas)} horas, porque o painel pode estar mostrando número velho.`,
          refs: [f.id],
        });
        continue;
      }
    }
    if (ultimoDado) {
      const limite = f.dias_sem_dado_para_alertar ?? p.fonte_dias_sem_dado;
      if (diasUteisEntre(ultimoDado, hoje, p.feriados) > limite) {
        out.push({
          id, tipo: "fonte_parada", gravidade: "atencao",
          titulo: `${f.nome}: parada desde ${ddmm(ultimoDado)}`,
          frase: fraseDeFonteSemDado(f, ultimoDado),
          refs: [f.id],
          desde: ultimoDado,
        } as AlertaDeFonte);
      }
    }
  }
  return juntarPorFamilia(out, fontes);
}

type AlertaDeFonte = Alerta & { desde?: DataISO };

/**
 * Duas fontes da mesma família paradas (Pluggy conta + cartão) pedem a MESMA ação: um alerta só.
 * A frase usa o dado mais NOVO entre elas ("nada desde X" é verdade para todas).
 */
function juntarPorFamilia(alertas: AlertaDeFonte[], fontes: Fonte[]): Alerta[] {
  const peso: Record<Gravidade, number> = { critico: 0, atencao: 1, info: 2 };
  const grupos = new Map<string, AlertaDeFonte[]>();
  for (const a of alertas) {
    const fam = a.desde ? familiaDaFonte(a.refs[0]!) : `__${a.id}`;
    grupos.set(fam, [...(grupos.get(fam) ?? []), a]);
  }
  const out: Alerta[] = [];
  for (const [fam, gs] of grupos) {
    if (gs.length === 1) {
      const { desde: _d, ...a } = gs[0]!;
      out.push(a);
      continue;
    }
    const desde = gs.map((g) => g.desde!).sort().at(-1)!;
    const primeira = fontes.find((f) => f.id === gs[0]!.refs[0])!;
    const nomes = gs.map((g) => fontes.find((f) => f.id === g.refs[0])?.nome ?? g.refs[0]!).join(" e ");
    out.push({
      id: `fonte_parada:${fam}`,
      tipo: "fonte_parada",
      gravidade: gs.map((g) => g.gravidade).sort((a, b) => peso[a] - peso[b])[0]!,
      titulo: `${nomes}: sem dado novo`,
      frase: fraseDeFonteSemDado(primeira, desde),
      refs: gs.flatMap((g) => g.refs),
    });
  }
  return out;
}

const NOME_DO_AVISO: Record<string, string> = {
  fin_comprovante_sem_par: "comprovantes sem par",
  fin_credito_sem_par: "créditos sem par",
  fin_planilha_conferencia: "conferência da planilha",
  fin_export_financeiro: "exportação do grupo",
  fin_extrato_off: "extrato desligado",
  fin_mercado_pago_off: "Mercado Pago desligado",
  fin_planilha_off: "planilha desligada",
};

const FRASE_DO_AVISO: Record<string, (n: number) => string> = {
  fin_comprovante_sem_par: (n) =>
    `Abra a Central do hub e ligue ${n === 1 ? "o comprovante sem par" : `os ${n} comprovantes sem par`} ao lançamento certo.`,
  fin_credito_sem_par: (n) =>
    `Abra a Central do hub e ache o cliente ${n === 1 ? "do crédito sem par" : `dos ${n} créditos sem par`}.`,
  fin_planilha_conferencia: () => "Faça a conferência semanal da planilha que está aberta na Central do hub.",
  fin_export_financeiro: () =>
    "Exporte a conversa do Financeiro no WhatsApp e suba no hub, porque o vigia dos 3 dias está cobrando.",
  fin_extrato_off: () => "Avise o responsável técnico que a leitura do extrato (Pluggy) está desligada.",
  fin_mercado_pago_off: () => "Avise o responsável técnico que a leitura do Mercado Pago está desligada.",
  fin_planilha_off: () => "Avise o responsável técnico que a leitura da planilha oficial está falhando.",
};

export function alertasDeAvisos(avisos: AvisoAberto[], hoje: DataISO): Alerta[] {
  const out: Alerta[] = [];
  for (const a of avisos) {
    if (a.quantidade <= 0) continue;
    const desde = dataDoDado(a.mais_antigo_em);
    const velho = desde !== null && diasEntre(desde, hoje) > 7;
    const nome = NOME_DO_AVISO[a.tipo] ?? a.tipo.replace(/^fin_/, "").replace(/_/g, " ");
    const frase = FRASE_DO_AVISO[a.tipo] ?? (() => `Abra a Central do hub e resolva os avisos de ${nome}.`);
    out.push({
      id: `avisos_abertos:${a.tipo}`,
      tipo: "avisos_abertos",
      gravidade: a.tipo.endsWith("_off") ? "critico" : velho ? "atencao" : "info",
      titulo: `${plural(a.quantidade, "aviso aberto", "avisos abertos")} na Central: ${nome}${desde ? ` (desde ${ddmm(desde)})` : ""}`,
      frase: frase(a.quantidade),
      quantidade: a.quantidade,
      refs: [a.tipo],
    });
  }
  return out;
}

const ORDEM_GRAVIDADE: Record<Gravidade, number> = { critico: 0, atencao: 1, info: 2 };

export function oQueMelhorar(entrada: EntradaDasRegras, op?: OpcoesDasRegras & { fila?: Cobranca[] }): OQueMelhorar {
  const p = op?.parametros ?? PARAMETROS_PADRAO;
  const hoje = hojeDe(entrada, op);
  const fila = op?.fila ?? quemCobrar(entrada, op);

  const inad = inadimplencia(entrada, hoje, p);
  const pmr = prazoMedio(entrada, hoje, p);
  const venc = vencidoTotal(fila);
  const rasc = rascunhosParados(entrada, hoje, p);
  const indicadores: Indicador[] = [
    inad, venc, pmr, aReceber30(entrada, hoje), ticketPorArea(entrada, hoje, p), rasc.ind,
  ];

  const alertas: Alerta[] = [];

  if (inad.situacao === "atencao" || inad.situacao === "ruim") {
    alertas.push({
      id: "inadimplencia", tipo: "inadimplencia", gravidade: inad.situacao === "ruim" ? "critico" : "atencao",
      titulo: `Inadimplência em ${inad.valor_texto}`,
      frase: `Reserve um horário fixo por dia para cobrar os vencidos, porque a inadimplência passou de ${porcento(p.inadimplencia.atencao_acima, 0)}.`,
      refs: [],
    });
  }

  const longos = fila.filter(
    (c) => c.confianca === "certo" && c.maior_atraso_dias > p.regua.socio_ate && c.acao.etapa !== "parar",
  );
  if (longos.length > 0) {
    const total = longos.reduce((s, c) => s + c.vencido_centavos, 0);
    alertas.push({
      id: "atraso_longo", tipo: "atraso_longo", gravidade: "critico",
      titulo: `${plural(longos.length, "cliente", "clientes")} com mais de ${p.regua.socio_ate} dias de atraso`,
      frase: `Leve ao sócio ${longos.length === 1 ? "o caso" : `os ${longos.length} casos`} com mais de ${p.regua.socio_ate} dias de atraso (${reais(total)}) para decidir entre acordo final e cobrança judicial.`,
      valor_centavos: total, quantidade: longos.length, refs: longos.map((c) => c.cliente_id),
    });
  }

  const paradas = fila.filter((c) => c.acao.etapa === "parar");
  if (paradas.length > 0) {
    const total = paradas.reduce((s, c) => s + c.total_em_aberto_centavos, 0);
    alertas.push({
      id: "atraso_longo:parar", tipo: "atraso_longo", gravidade: "info",
      titulo: `${plural(paradas.length, "dívida antiga", "dívidas antigas")} para avaliar baixa`,
      frase: `Decida com o sócio se dá baixa como perda ${paradas.length === 1 ? "na dívida antiga" : `nas ${paradas.length} dívidas antigas`} (${reais(total)}), para elas pararem de inflar o "a receber".`,
      valor_centavos: total, quantidade: paradas.length, refs: paradas.map((c) => c.cliente_id),
    });
  }

  alertas.push(...despesas(entrada, hoje, p));

  if (rasc.ids.length > 0) {
    alertas.push({
      id: "rascunhos_parados", tipo: "rascunhos_parados", gravidade: rasc.ids.length > 10 ? "critico" : "atencao",
      titulo: `${plural(rasc.ids.length, "rascunho parado", "rascunhos parados")} (${reais(rasc.total)})`,
      frase: `Confirme ou descarte no hub os ${plural(rasc.ids.length, "rascunho", "rascunhos")} parados há mais de ${p.rascunho_parado_dias} dias, para o caixa ficar certo.`,
      valor_centavos: rasc.total, quantidade: rasc.ids.length, refs: rasc.ids,
    });
  }

  const dobras = possiveisDobras(entrada.movimentos);
  if (dobras.length > 0) {
    const total = dobras.reduce((s, [a]) => s + a.valor_centavos, 0);
    alertas.push({
      id: "possiveis_dobras", tipo: "possiveis_dobras", gravidade: "atencao",
      titulo: `${plural(dobras.length, "possível dobra", "possíveis dobras")} Mercado Pago × Pluggy`,
      frase: `Confira ${dobras.length === 1 ? "o par" : `os ${dobras.length} pares`} de mesmo valor e mesmo dia e descarte no hub o lançamento repetido do Pluggy.`,
      valor_centavos: total, quantidade: dobras.length, refs: dobras.flatMap(([a, b]) => [a.id, b.id]),
    });
  }

  // Contrato assinado sem entrada: pelos contratos (quando a entrada é conhecida) e pelos cruzamentos do coletor.
  const contratosSemEntrada = entrada.contratos.filter(
    (c) =>
      !c.cancelado &&
      dataValida(c.assinado_em) &&
      (c.entrada_centavos ?? 0) > 0 &&
      typeof c.entrada_recebida_centavos === "number" &&
      c.entrada_recebida_centavos < (c.entrada_centavos ?? 0) &&
      diasEntre(c.assinado_em, hoje) > p.contrato_sem_entrada_dias,
  );
  const recebiveisSemEntrada = entrada.recebiveis.filter((r) => {
    const nasceu = r.emitido_em ?? r.vencimento;
    return (
      !r.cancelado &&
      r.sem_entrada === true &&
      (r.pago_centavos ?? 0) === 0 &&
      dataValida(nasceu) &&
      diasEntre(nasceu, hoje) > p.contrato_sem_entrada_dias
    );
  });
  const nSemEntrada = new Set([
    ...contratosSemEntrada.map((c) => c.cliente_id),
    ...recebiveisSemEntrada.map((r) => r.cliente_id),
  ]).size;
  if (nSemEntrada > 0) {
    const total =
      contratosSemEntrada.reduce((s, c) => s + ((c.entrada_centavos ?? 0) - (c.entrada_recebida_centavos ?? 0)), 0) +
      recebiveisSemEntrada
        .filter((r) => !r.valor_desconhecido)
        .reduce((s, r) => s + emAberto(r.valor_centavos, r.pago_centavos), 0);
    alertas.push({
      id: "contrato_sem_entrada", tipo: "contrato_sem_entrada", gravidade: "critico",
      titulo: `${plural(nSemEntrada, "cliente assinou", "clientes assinaram")} contrato e não pagou a entrada`,
      frase: `Confirme com o advogado do caso e ligue para ${nSemEntrada === 1 ? "o cliente que assinou" : `os ${nSemEntrada} clientes que assinaram`} sem pagar a entrada${total > 0 ? ` (${reais(total)})` : ""}, para combinar a data antes de o trabalho avançar.`,
      ...(total > 0 ? { valor_centavos: total } : {}),
      quantidade: nSemEntrada,
      refs: [...contratosSemEntrada.map((c) => c.id), ...recebiveisSemEntrada.map((r) => r.id)],
    });
  }

  const semVenc = entrada.recebiveis.filter(
    (r) =>
      !r.cancelado &&
      !r.valor_desconhecido &&
      certo(r) &&
      emAberto(r.valor_centavos, r.pago_centavos) > 0 &&
      (!dataValida(r.vencimento) || r.vencimento_estimado === true),
  );
  if (semVenc.length > 0) {
    const total = semVenc.reduce((s, r) => s + emAberto(r.valor_centavos, r.pago_centavos), 0);
    alertas.push({
      id: "recebivel_sem_vencimento", tipo: "recebivel_sem_vencimento", gravidade: "atencao",
      titulo: `${plural(semVenc.length, "valor a receber", "valores a receber")} sem vencimento`,
      frase: `Registre a data de vencimento ${semVenc.length === 1 ? "do valor" : `dos ${semVenc.length} valores`} a receber sem data (${reais(total)}), para a cobrança não depender de estimativa.`,
      valor_centavos: total, quantidade: semVenc.length, refs: semVenc.map((r) => r.id),
    });
  }

  const semValor = entrada.recebiveis.filter((r) => !r.cancelado && r.valor_desconhecido === true);
  if (semValor.length > 0) {
    const n = new Set(semValor.map((r) => r.cliente_id)).size;
    alertas.push({
      id: "recebivel_sem_valor", tipo: "recebivel_sem_valor", gravidade: "atencao",
      titulo: `${plural(n, "cliente", "clientes")} com contrato sem valor no hub`,
      frase: `Preencha o valor do contrato no caso ${n === 1 ? "desse cliente" : `desses ${n} clientes`}, para o painel saber quanto falta receber.`,
      quantidade: n, refs: semValor.map((r) => r.id),
    });
  }

  const semana = entrada.recebiveis.filter((r) => {
    if (!cobravel(r) || !certo(r)) return false;
    const d = diasEntre(hoje, r.vencimento as DataISO);
    return d >= 0 && d <= 7;
  });
  if (semana.length > 0) {
    const total = semana.reduce((s, r) => s + emAberto(r.valor_centavos, r.pago_centavos), 0);
    alertas.push({
      id: "vence_esta_semana", tipo: "vence_esta_semana", gravidade: "info",
      titulo: `${plural(semana.length, "parcela vence", "parcelas vencem")} nos próximos 7 dias`,
      frase: `Mande o lembrete cordial com o Pix 2 ou 3 dias antes de cada vencimento da semana (${reais(total)}).`,
      valor_centavos: total, quantidade: semana.length, refs: semana.map((r) => r.id),
    });
  }

  // Ticket que caiu: últimos N dias contra os N anteriores.
  const j = p.ticket.janela_dias;
  const atual = ticketsPorArea(entrada, somarDias(hoje, -j), hoje);
  const antes = ticketsPorArea(entrada, somarDias(hoje, -2 * j), somarDias(hoje, -j));
  for (const [area, a] of [...atual].sort((x, y) => x[0].localeCompare(y[0]))) {
    const b = antes.get(area);
    if (!b || a.n < p.ticket.minimo_contratos || b.n < p.ticket.minimo_contratos) continue;
    const queda = ((b.media - a.media) / b.media) * 100;
    if (queda >= p.ticket.queda_percentual) {
      alertas.push({
        id: `ticket_caiu:${area}`, tipo: "ticket_caiu", gravidade: "atencao",
        titulo: `Ticket de ${area} caiu ${porcento(queda, 0)}`,
        frase: `Revise o preço e os descontos das propostas de ${area}, porque o ticket médio caiu de ${reais(b.media)} para ${reais(a.media)}.`,
        valor_centavos: b.media - a.media, quantidade: a.n, refs: [],
      });
    }
  }

  alertas.push(...alertasDeAvisos(entrada.avisos ?? [], hoje));
  alertas.push(...alertasDeFontes(entrada.fontes, entrada.gerado_em, hoje, p));

  alertas.sort(
    (a, b) =>
      ORDEM_GRAVIDADE[a.gravidade] - ORDEM_GRAVIDADE[b.gravidade] ||
      (b.valor_centavos ?? 0) - (a.valor_centavos ?? 0) ||
      a.id.localeCompare(b.id),
  );
  return { indicadores, alertas };
}
