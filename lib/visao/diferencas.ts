import { dia, reais } from "@/lib/formato";
import { CENTAVOS_DE_FOLGA, DIAS_DA_FATURA, diasDe } from "./casar-com-planilha";
import { fimDoMes, normalizar } from "./contas";
import { ehDistribuicao } from "./distribuicao";
import { bancoQueCasa, DA_PLANILHA, DO_BANCO, ehDoMercadoPago, ehLinhaAlfaDoMes, FOLGA_DO_TOTAL_ALFA_CENTS, linhaAlfaDoMes } from "./regua-da-planilha";
import { BB_NAO_USADO_DESDE, ehBancoDoBrasil } from "./rotulos";
import type { Data, Direcao, LinhaDoExtrato, Visao } from "./tipos";

/**
 * Banco × planilha do mês, como as conciliações feitas à mão em 16/10/2026 (conciliacao-outubro.md): o que entrou e
 * saiu no extrato do Mercado Pago contra as linhas da planilha com banco = Mercado Pago, e CADA diferença com o seu
 * motivo. A conta fecha: banco − planilha = a soma do que cada motivo explica (`na_conta`).
 *
 * - O lado do banco é o caixa da conta: Pix, boleto, liberações e o PAGAMENTO da fatura. A compra no cartão não entra
 *   (ela é conferida dentro da fatura); a entrada do Pluggy repetida pelo Mercado Pago também não.
 * - O lado da planilha são as linhas lançadas (não as agendadas) de 4. Entradas, 5. Saídas e 11. Obra.
 * - Banco do Brasil (até setembro), Asaas e cartões dos sócios: só a planilha, informativo. Desde outubro o
 *   escritório não usa o BB (16/10): linha marcada como BB é para conferir.
 */

export type MotivoDaDiferenca =
  | "falta_lancar"
  | "depois_da_planilha"
  | "distribuicao_a_lancar"
  | "so_na_planilha"
  | "alfa_do_mes"
  | "cartao_fatura"
  | "data_diferente"
  | "sem_valor"
  | "dobra_na_planilha"
  | "dobra_pluggy_mp"
  | "bb_nao_usado"
  | "centavos"
  | "outro_mes"
  | "banco_que_nao_ve"
  | "agendado";

/** Na ordem da tela: primeiro o que pede ação. `casou` só fecha a conta (não aparece). */
const ORDEM: MotivoDaDiferenca[] = [
  "falta_lancar",
  "depois_da_planilha",
  "distribuicao_a_lancar",
  "so_na_planilha",
  "alfa_do_mes",
  "cartao_fatura",
  "data_diferente",
  "sem_valor",
  "dobra_na_planilha",
  "dobra_pluggy_mp",
  "bb_nao_usado",
  "centavos",
  "outro_mes",
  "banco_que_nao_ve",
  "agendado",
];

export type TomDaDiferenca = "ruim" | "atencao" | "info" | "neutro" | "bom";

const MOTIVO: Record<MotivoDaDiferenca, { titulo: string; o_que_fazer: string; tom: TomDaDiferenca; pede_acao: boolean }> = {
  falta_lancar: {
    titulo: "No banco, falta lançar na planilha",
    o_que_fazer: "Lançar na planilha: a data é de antes da última linha lançada, ficou para trás.",
    tom: "atencao",
    pede_acao: true,
  },
  depois_da_planilha: {
    titulo: "No banco, depois da última data da planilha",
    o_que_fazer: "Lançar na planilha: é o atraso normal de lançamento.",
    tom: "info",
    pede_acao: true,
  },
  // 19/11/2026 (opção A do maestro): o Pix aos sócios sem par não é o "falta lançar" genérico. A aba 9. Dividendos
  // é só fórmula (calcula o rateio; não registra pagamento), então o lugar de lançar é a 5. Saídas, com a categoria
  // que a régua da distribuição já reconhece (distribuicao.ts) — aí o par casa e a linha sai daqui.
  distribuicao_a_lancar: {
    titulo: "Distribuição aos sócios: lançar na 5. Saídas como FCP - Distribuição de Lucros",
    o_que_fazer:
      "Lançar na 5. Saídas, plano FCP - Financiamentos Capital Próprio (Saídas), conta FCP - Distribuição de Lucros, com a data e o valor do Pix. A aba 9. Dividendos não serve para isso: ela só calcula o rateio, não registra o pagamento.",
    tom: "atencao",
    pede_acao: true,
  },
  so_na_planilha: {
    titulo: "Na planilha, sem par no banco",
    o_que_fazer: "Conferir valor, data e banco da linha. Se estiver certa, o banco ainda não trouxe (veja a Saúde dos dados).",
    tom: "ruim",
    pede_acao: true,
  },
  alfa_do_mes: {
    titulo: "Assinaturas ALFA no cartão: vão para a linha do fim do mês",
    o_que_fazer: "",
    tom: "info",
    pede_acao: false,
  },
  cartao_fatura: {
    titulo: "Cartão do Mercado Pago: compra na data da fatura × planilha no vencimento",
    o_que_fazer: "Nada a fazer: a fatura se confere pela soma, e o pagamento dela não conta duas vezes.",
    tom: "info",
    pede_acao: false,
  },
  data_diferente: {
    titulo: "Data diferente (mais de 3 dias)",
    o_que_fazer: "Corrigir a data (coluna B) na planilha.",
    tom: "atencao",
    pede_acao: true,
  },
  sem_valor: {
    titulo: "Linha da planilha sem valor",
    o_que_fazer: "Preencher o valor na planilha.",
    tom: "atencao",
    pede_acao: true,
  },
  dobra_na_planilha: {
    titulo: "Possível lançamento em dobro na planilha",
    o_que_fazer: "Ver no extrato se houve mesmo duas cobranças; se não, apagar a linha que sobra.",
    tom: "atencao",
    pede_acao: true,
  },
  dobra_pluggy_mp: {
    titulo: "Possível dobra Pluggy × Mercado Pago",
    o_que_fazer: "Conferir no hub e descartar a repetida: as duas estão na soma do painel.",
    tom: "atencao",
    pede_acao: true,
  },
  bb_nao_usado: {
    titulo: "Lançada como Banco do Brasil, que não é mais usado — conferir o banco",
    o_que_fazer: "O escritório não usa o Banco do Brasil desde outubro: conferir por onde o dinheiro passou e corrigir a coluna BANCO.",
    tom: "atencao",
    pede_acao: true,
  },
  centavos: {
    titulo: "Casou com diferença de centavos",
    o_que_fazer: "Opcional: acertar o centavo na planilha. Até R$ 0,05 conta como casado.",
    tom: "neutro",
    pede_acao: false,
  },
  outro_mes: {
    titulo: "O par está no mês vizinho",
    o_que_fazer: "Nada a fazer: banco e planilha ficaram dos dois lados da virada do mês.",
    tom: "neutro",
    pede_acao: false,
  },
  banco_que_nao_ve: {
    titulo: "Banco que o painel não vê (só na planilha)",
    o_que_fazer: "Informativo: o painel não tem o extrato dessas contas. Conferir no próprio banco.",
    tom: "neutro",
    pede_acao: false,
  },
  agendado: {
    titulo: "Agendado na planilha (ainda não aconteceu)",
    o_que_fazer: "Nada a fazer agora.",
    tom: "neutro",
    pede_acao: false,
  },
};

export interface LinhaDaDiferenca {
  id: string;
  lado: "banco" | "planilha";
  data: Data;
  direcao: Direcao;
  valor_cents: number;
  descricao: string;
  nome: string | null;
  banco: string | null;
  linha_da_planilha: number | null;
  nota: string | null;
  /** Só em "data diferente", no lado do banco: a linha da planilha com o mesmo valor em outra data. */
  par_id?: string;
}

export interface Diferenca {
  motivo: MotivoDaDiferenca;
  titulo: string;
  o_que_fazer: string;
  tom: TomDaDiferenca;
  pede_acao: boolean;
  linhas: LinhaDaDiferenca[];
  /** Soma das linhas mostradas. */
  valor_cents: number;
  /** Quanto o motivo explica de banco − planilha no Mercado Pago. null = informativo, fora da conta. */
  na_conta: { entradas: number; saidas: number } | null;
  detalhe: string | null;
}

export interface LadoALado {
  banco: number;
  planilha: number;
  linhas_banco: number;
  linhas_planilha: number;
}

export interface OutroBanco {
  nome: string;
  entrou: number;
  saiu: number;
  linhas: number;
  nota: string;
}

export interface ResumoAlfa {
  liberacoes: number;
  soma_cents: number;
  /** O último dia do mês: a data da linha "ALFA Mercado Pago". */
  data_da_linha: Data;
  linha: { id: string; data: Data; valor_cents: number; linha_da_planilha: number | null } | null;
  situacao: "aguardando" | "bateu" | "diferente" | "falta_a_linha";
}

export interface BancoXPlanilha {
  mes: string;
  de: Data;
  ate: Data;
  planilha_vai_ate: { entradas: Data | null; saidas: Data | null };
  mercado_pago: { entradas: LadoALado; saidas: LadoALado };
  casou: { linhas: number; valor_cents: number };
  outros: OutroBanco[];
  alfa: ResumoAlfa | null;
  diferencas: Diferenca[];
  /** banco − planilha que nenhum motivo explicou (tem de ser zero; os testes conferem). */
  sem_explicacao: { entradas: number; saidas: number };
  /** Todo real do Mercado Pago tem par na planilha ou um motivo de calendário/atraso. */
  da_certo: boolean;
  /** Linhas que pedem ação de alguém. */
  pendencias: number;
}

const soma = (ls: { valor_cents: number }[]) => ls.reduce((t, l) => t + l.valor_cents, 0);
const ehCartao = (l: LinhaDoExtrato) => l.conta === "cartao_credito" || l.fonte === "pluggy_cartao";
const doPlanilha = (l: LinhaDoExtrato | undefined): l is LinhaDoExtrato => !!l && DA_PLANILHA.has(l.fonte);

export function linhaDaDiferenca(l: LinhaDoExtrato, nota: string | null = null): LinhaDaDiferenca {
  return {
    id: l.id,
    lado: DO_BANCO.has(l.fonte) ? "banco" : "planilha",
    data: l.data_no_caixa,
    direcao: l.direcao,
    valor_cents: l.valor_cents,
    descricao: l.descricao,
    nome: l.pessoa?.nome ?? null,
    banco: l.banco,
    linha_da_planilha: l.conferencia.linha_da_planilha,
    nota,
  };
}

/** O dia do mês em que a fatura do cartão do Mercado Pago vence (07 em 2026): pelo saldo, ou pelas linhas casadas. */
export function diaDoVencimento(v: Visao, linhasDoCartao: LinhaDoExtrato[]): number | null {
  const doSaldo = v.saldos?.contas.find((c) => c.tipo === "cartao_credito" && c.cartao?.vencimento)?.cartao?.vencimento;
  if (doSaldo) return Number(doSaldo.slice(8, 10));
  const conta = new Map<number, number>();
  for (const l of linhasDoCartao) conta.set(Number(l.data.slice(8, 10)), (conta.get(Number(l.data.slice(8, 10))) ?? 0) + 1);
  return [...conta].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
}

/** O dia de vencimento mais perto da data (no mês dela, no anterior ou no seguinte). */
function vencimentoMaisPerto(d: Data, diaV: number): Data {
  const candidatos = [-1, 0, 1].map((n) => {
    const base = new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + n, 1));
    const mes = base.toISOString().slice(0, 7);
    const fim = Number(fimDoMes(mes).slice(8, 10));
    return `${mes}-${String(Math.min(diaV, fim)).padStart(2, "0")}`;
  });
  return candidatos.sort((a, b) => Math.abs(diasDe(d, a)) - Math.abs(diasDe(d, b)))[0]!;
}

/**
 * A linha da planilha pode ser o par de "data diferente" de uma transação do banco do mês? (BI × painel, 20/10/2026:
 * o Pix de 16/10 de R$ 3.000 casava com a linha 1439, de 18/09, que já conta em setembro.)
 *
 * Não pode quando ela já é de outro dinheiro: tem par (casada com outra transação) ou já conta na soma de outro mês.
 * Sobra a linha sem par que está na soma deste mês (o mesmo dinheiro duas vezes) ou fora de toda soma.
 */
export function podeSerParDeDataDiferente(l: LinhaDoExtrato, mes: string): boolean {
  const casada = l.conferencia.par_ids.length > 0 || l.conferencia.par === "casou" || l.conferencia.par === "antes_do_banco";
  const contaEmOutroMes = l.na_soma && l.data_no_caixa.slice(0, 7) !== mes;
  return !casada && !contaEmOutroMes;
}

function grupoDoBanco(banco: string | null): string {
  if (ehBancoDoBrasil(banco)) return "Banco do Brasil";
  const n = normalizar(banco ?? "");
  if (n.includes("asaas")) return "Asaas";
  if (n.includes("cartao")) return "Cartões dos sócios";
  return banco ?? "Sem banco";
}

export function bancoXPlanilha(v: Visao, mes: string = v.hoje.slice(0, 7)): BancoXPlanilha {
  const de = `${mes}-01`;
  const fim = fimDoMes(mes);
  const ate = fim < v.hoje ? fim : v.hoje;
  const noMes = (d: Data) => d >= de && d <= ate;
  const ano = v.hoje.slice(0, 4);
  const bbNaoUsado = de >= BB_NAO_USADO_DESDE;
  const porId = new Map(v.extrato.map((l) => [l.id, l] as const));
  const parDe = (l: LinhaDoExtrato) => (l.conferencia.situacao === "conferido" ? l.conferencia.par_ids.map((id) => porId.get(id)).filter(doPlanilha) : []);

  // ── a possível dobra Pluggy × Mercado Pago: de cada par, uma fica de fora do lado do banco (a não conferida; no empate, a que a
  // regra não usa: entrada vale pelo Mercado Pago, saída pelo Pluggy)
  const fora = new Set<string>();
  const dobras: [LinhaDoExtrato, LinhaDoExtrato][] = [];
  const peso = (l: LinhaDoExtrato) => (l.conferencia.situacao === "conferido" ? 2 : 0) + ((l.fonte === "mercado_pago") === (l.direcao === "entrada") ? 1 : 0);
  for (const l of v.extrato) {
    if (!bancoQueCasa(l) || !l.na_soma || !noMes(l.data_no_caixa) || fora.has(l.id) || dobras.some((d) => d.includes(l))) continue;
    for (const id of l.possivel_dobra_com) {
      const o = porId.get(id);
      if (!o || !bancoQueCasa(o) || !o.na_soma || fora.has(o.id) || dobras.some((d) => d.includes(o))) continue;
      const [fica, sai] = peso(l) >= peso(o) ? [l, o] : [o, l];
      fora.add(sai.id);
      dobras.push([fica, sai]);
      break;
    }
  }

  // ── os dois lados do Mercado Pago no mês
  const banco = v.extrato.filter((l) => bancoQueCasa(l) && !ehCartao(l) && noMes(l.data_no_caixa) && !fora.has(l.id));
  const faturas = v.extrato.filter(
    (l) => DO_BANCO.has(l.fonte) && l.natureza === "transferencia_cartao" && l.direcao === "saida" && !ehCartao(l) && l.situacao !== "removida" && noMes(l.data_no_caixa),
  );
  const planilha = v.extrato.filter((l) => DA_PLANILHA.has(l.fonte) && l.situacao === "registrada" && ehDoMercadoPago(l.banco) && noMes(l.data));
  const doBanco = new Set([...banco, ...faturas].map((l) => l.id));
  const daPlanilha = new Set(planilha.map((l) => l.id));

  const ultima = (fontes: string[]) =>
    v.extrato
      .filter((l) => fontes.includes(l.fonte) && l.situacao === "registrada" && l.data <= ate)
      .reduce<Data | null>((m, l) => (m === null || l.data > m ? l.data : m), null);
  const vaiAte = { entradas: ultima(["planilha_entradas"]), saidas: ultima(["planilha_saidas", "planilha_obra"]) };

  // ── a conta: cada linha dos dois lados entra uma vez só, num motivo
  const itens = new Map<MotivoDaDiferenca | "casou", { linhas: LinhaDaDiferenca[]; e: number; s: number; conta: boolean; detalhe: string | null; o_que_fazer?: string; tom?: TomDaDiferenca }>();
  const item = (m: MotivoDaDiferenca | "casou") => {
    let x = itens.get(m);
    if (!x) itens.set(m, (x = { linhas: [], e: 0, s: 0, conta: false, detalhe: null }));
    return x;
  };
  const contadas = new Set<string>();
  const naConta = (m: MotivoDaDiferenca | "casou", l: LinhaDoExtrato) => {
    const sinal = doBanco.has(l.id) ? 1 : daPlanilha.has(l.id) ? -1 : 0;
    const x = item(m);
    x.conta = true;
    if (sinal === 0 || contadas.has(l.id)) return;
    contadas.add(l.id);
    if (l.direcao === "entrada") x.e += sinal * l.valor_cents;
    else x.s += sinal * l.valor_cents;
  };
  const mostrar = (m: MotivoDaDiferenca, l: LinhaDoExtrato, nota: string | null = null, par_id?: string) =>
    item(m).linhas.push(par_id ? { ...linhaDaDiferenca(l, nota), par_id } : linhaDaDiferenca(l, nota));
  const ondeNaPlanilha = (p: LinhaDoExtrato) => `na planilha em ${dia(p.data, ano)}${p.conferencia.linha_da_planilha ? ` (linha ${p.conferencia.linha_da_planilha})` : ""}`;

  // ── 1. o banco do mês
  let casouLinhas = 0;
  let casouValor = 0;
  const liberacoes: LinhaDoExtrato[] = [];
  const semPar: LinhaDoExtrato[] = [];
  for (const b of banco) {
    if (b.conferencia.regua === "alfa_do_mes") {
      liberacoes.push(b);
      naConta("alfa_do_mes", b);
      continue;
    }
    const pares = parDe(b);
    if (pares.length === 0) {
      semPar.push(b);
      continue;
    }
    const foraDoMes = pares.filter((p) => !daPlanilha.has(p.id));
    const motivo = foraDoMes.length > 0 ? "outro_mes" : b.valor_cents !== soma(pares) ? "centavos" : "casou";
    naConta(motivo, b);
    pares.forEach((p) => naConta(motivo, p));
    if (motivo === "casou") {
      casouLinhas++;
      casouValor += b.valor_cents;
    } else if (motivo === "outro_mes") mostrar(motivo, b, pares.map(ondeNaPlanilha).join("; "));
    else mostrar(motivo, b, `banco ${reais(b.valor_cents)} × planilha ${reais(soma(pares))} (${pares.map(ondeNaPlanilha).join("; ")})`);
  }

  // ── 2. o cartão: o pagamento da fatura contra as linhas da planilha das compras dessa fatura
  const comPar = new Set(v.extrato.filter((l) => DO_BANCO.has(l.fonte)).flatMap((l) => parDe(l).map((p) => p.id)));
  const comprasCasadas = v.extrato.filter((l) => l.fonte === "pluggy_cartao" && l.direcao === "saida" && l.natureza === "movimento" && parDe(l).length > 0);
  const linhasDoCartao = [...new Map(comprasCasadas.flatMap((c) => parDe(c).map((p) => [p.id, p] as const))).values()];
  const diaV = diaDoVencimento(v, linhasDoCartao);
  const vencDe = (p: LinhaDoExtrato) => (diaV ? vencimentoMaisPerto(p.data, diaV) : p.data);
  // A linha sem par lançada no dia do vencimento também é da fatura (ex.: 5 cobranças do mesmo serviço numa linha só).
  const soltasNoVencimento = planilha.filter((p) => p.direcao === "saida" && !comPar.has(p.id) && diaV !== null && Number(p.data.slice(8, 10)) === diaV);
  const naFatura = new Set<string>();
  const faturasQueBatem: LinhaDoExtrato[] = [];
  for (const f of faturas) {
    const daFatura = [...linhasDoCartao, ...soltasNoVencimento].filter(
      (p) => !naFatura.has(p.id) && diasDe(vencDe(p), f.data_no_caixa) >= 0 && diasDe(vencDe(p), f.data_no_caixa) <= 10,
    );
    daFatura.forEach((p) => naFatura.add(p.id));
    naConta("cartao_fatura", f);
    daFatura.forEach((p) => naConta("cartao_fatura", p));
    const t = soma(daFatura);
    const dif = f.valor_cents - t;
    const bate = Math.abs(dif) <= FOLGA_DO_TOTAL_ALFA_CENTS;
    if (bate) faturasQueBatem.push(f);
    mostrar(
      "cartao_fatura",
      f,
      `Fatura paga em ${dia(f.data_no_caixa, ano)}: ${reais(f.valor_cents)}. Na planilha, ${daFatura.length} ${daFatura.length === 1 ? "linha" : "linhas"} desta fatura: ${reais(t)}` +
        (dif === 0 ? " — bate." : bate ? ` — diferença de ${reais(Math.abs(dif))}, arredondamento.` : ` — diferença de ${reais(Math.abs(dif))}: conferir as linhas da fatura.`),
    );
    if (!bate) item("cartao_fatura").tom = "atencao";
  }
  for (const c of comprasCasadas) {
    const ps = parDe(c);
    const venc = ps.map((p) => p.data).sort()[0]!;
    const doMes = ps.some((p) => noMes(p.data) || naFatura.has(p.id));
    if (doMes && venc !== c.data) mostrar("cartao_fatura", c, `compra de ${dia(c.data, ano)}; ${ps.map(ondeNaPlanilha).join("; ")}`);
    if (doMes && c.valor_cents !== soma(ps)) {
      mostrar("centavos", c, `compra no cartão: banco ${reais(c.valor_cents)} × planilha ${reais(soma(ps))} (${ps.map(ondeNaPlanilha).join("; ")}); a diferença já está na fatura`);
    }
    // A linha da compra no cartão vai com a data do vencimento da fatura.
    for (const p of ps) {
      if (diaV && p.data >= de && p.data <= fim && Number(p.data.slice(8, 10)) !== diaV) {
        mostrar("data_diferente", p, `compra no cartão de ${dia(c.data, ano)}: a data deveria ser ${dia(vencDe(p), ano)}, o vencimento da fatura`);
      }
    }
  }
  for (const p of linhasDoCartao) {
    if (!daPlanilha.has(p.id) || contadas.has(p.id)) continue;
    naConta("cartao_fatura", p);
    mostrar("cartao_fatura", p, "compra no cartão cuja fatura não foi paga neste mês");
  }
  // Compra no cartão sem linha própria (não entra na conta: o banco conta a fatura, não a compra). Se a fatura em
  // que ela caiu bate pela soma, está na planilha; senão, falta lançar.
  for (const c of v.extrato) {
    if (c.fonte !== "pluggy_cartao" || c.direcao !== "saida" || !bancoQueCasa(c) || parDe(c).length > 0) continue;
    const f = faturasQueBatem.find((x) => diasDe(c.data, x.data_no_caixa) > 0 && diasDe(c.data, x.data_no_caixa) <= DIAS_DA_FATURA + 5);
    if (f) {
      mostrar("cartao_fatura", c, `compra de ${dia(c.data, ano)} sem linha própria na planilha: entra na soma da fatura paga em ${dia(f.data_no_caixa, ano)}`);
      continue;
    }
    if (!noMes(c.data_no_caixa)) continue;
    const depois = vaiAte.saidas !== null && c.data_no_caixa > vaiAte.saidas;
    mostrar(depois ? "depois_da_planilha" : "falta_lancar", c, "compra no cartão: lançar com a data do vencimento da fatura");
  }

  // ── 3. o banco sem par: data diferente (o mesmo valor na planilha, de 4 a 31 dias), atraso ou falta
  const livres = v.extrato.filter(
    (l) =>
      DA_PLANILHA.has(l.fonte) &&
      l.situacao === "registrada" &&
      ehDoMercadoPago(l.banco) &&
      !comPar.has(l.id) &&
      !naFatura.has(l.id) &&
      !ehLinhaAlfaDoMes(l) &&
      podeSerParDeDataDiferente(l, mes),
  );
  const usadas = new Set<string>();
  for (const b of semPar) {
    const p = livres
      .filter((q) => !usadas.has(q.id) && q.direcao === b.direcao && Math.abs(q.valor_cents - b.valor_cents) <= CENTAVOS_DE_FOLGA)
      .map((q) => ({ q, d: Math.abs(diasDe(b.data_no_caixa, q.data)) }))
      .filter((x) => x.d > 3 && x.d <= 31)
      .sort((a, b2) => a.d - b2.d)[0]?.q;
    if (p) {
      usadas.add(p.id);
      naConta("data_diferente", b);
      naConta("data_diferente", p);
      mostrar("data_diferente", b, `${ondeNaPlanilha(p)}: corrigir para ${dia(b.data_no_caixa, ano)}`, p.id);
      continue;
    }
    const limite = b.direcao === "entrada" ? vaiAte.entradas : vaiAte.saidas;
    // A distribuição aos sócios sem par tem o seu motivo (o lugar e a categoria de lançar), antes ou depois da última data.
    const motivo = ehDistribuicao(b) ? "distribuicao_a_lancar" : limite !== null && b.data_no_caixa > limite ? "depois_da_planilha" : "falta_lancar";
    naConta(motivo, b);
    mostrar(motivo, b);
  }

  // ── 4. a planilha do mês que sobrou
  const linhasAlfa = v.extrato.filter(ehLinhaAlfaDoMes);
  for (const p of planilha) {
    if (contadas.has(p.id)) continue;
    if (ehLinhaAlfaDoMes(p)) naConta("alfa_do_mes", p);
    else if (p.valor_cents === 0) naConta("sem_valor", p);
    else if (comPar.has(p.id)) {
      naConta("outro_mes", p);
      mostrar("outro_mes", p, "o par no banco é de fora do mês");
    } else {
      naConta("so_na_planilha", p);
      mostrar("so_na_planilha", p);
    }
  }

  // ── 5. ALFA: a soma das liberações do mês contra a linha do último dia
  let alfa: ResumoAlfa | null = null;
  if (liberacoes.length > 0 || linhasAlfa.some((l) => l.data.slice(0, 7) === mes)) {
    const s = soma(liberacoes);
    const linha = linhaAlfaDoMes(linhasAlfa, mes, s);
    const situacao: ResumoAlfa["situacao"] = linha
      ? Math.abs(s - linha.valor_cents) <= FOLGA_DO_TOTAL_ALFA_CENTS
        ? "bateu"
        : "diferente"
      : fim >= v.hoje
        ? "aguardando"
        : "falta_a_linha";
    alfa = {
      liberacoes: liberacoes.length,
      soma_cents: s,
      data_da_linha: fim,
      linha: linha ? { id: linha.id, data: linha.data, valor_cents: linha.valor_cents, linha_da_planilha: linha.conferencia.linha_da_planilha } : null,
      situacao,
    };
    const x = item("alfa_do_mes");
    for (const l of [...liberacoes].sort((a, b) => a.data_no_caixa.localeCompare(b.data_no_caixa))) {
      x.linhas.push(linhaDaDiferenca(l, l.data !== l.data_no_caixa ? `venda de ${dia(l.data, ano)}` : null));
    }
    const qt = `${liberacoes.length} ${liberacoes.length === 1 ? "liberação" : "liberações"}`;
    x.detalhe = `Soma do mês: ${reais(s)} (${qt} até ${dia(ate, ano)}). A linha "ALFA Mercado Pago" de ${dia(fim, ano)} deve dar ${reais(s)}${fim > v.hoje ? "; se o Mercado Pago liberar mais até lá, ela sobe" : ""}.`;
    if (situacao === "aguardando") {
      x.o_que_fazer = `Nada a fazer até ${dia(fim, ano)}. No último dia do mês, lançar a linha "ALFA Mercado Pago" com a soma das liberações.`;
    } else if (situacao === "bateu") {
      x.o_que_fazer = `Nada a fazer: a linha ${linha!.conferencia.linha_da_planilha ?? ""} (${reais(linha!.valor_cents)}) bate com a soma.`.replace("linha  (", "linha (");
      x.tom = "bom";
    } else if (situacao === "diferente") {
      x.o_que_fazer = `Conferir a linha "ALFA Mercado Pago" (${reais(linha!.valor_cents)}): as liberações somam ${reais(s)}, diferença de ${reais(Math.abs(s - linha!.valor_cents))}.`;
      x.tom = "atencao";
    } else {
      x.o_que_fazer = `Lançar a linha "ALFA Mercado Pago" de ${dia(fim, ano)} com ${reais(s)}.`;
      x.tom = "atencao";
    }
  }

  // ── 6. informativos, fora da conta
  const doMesInteiro = (l: LinhaDoExtrato) => DA_PLANILHA.has(l.fonte) && l.data >= de && l.data <= fim;
  for (const l of v.extrato) if (doMesInteiro(l) && l.valor_cents === 0) mostrar("sem_valor", l, l.banco && !ehDoMercadoPago(l.banco) ? `banco: ${l.banco}` : null);

  for (const [fica, sai] of dobras) {
    mostrar("dobra_pluggy_mp", sai, `parece o mesmo dinheiro que "${fica.descricao}" (${fica.fonte === "mercado_pago" ? "Mercado Pago" : "Pluggy"}) de ${dia(fica.data_no_caixa, ano)}`);
  }

  // Lançamento em dobro na planilha: mesmo valor e mesmo fornecedor, a até 7 dias (em bancos ou dias diferentes).
  // Só com o nome do fornecedor ou do cliente (sem nome, valor redondo repete à toa); o assinante ALFA fica de fora.
  const candidatas = v.extrato.filter(
    (l) => doMesInteiro(l) && l.valor_cents > 0 && !l.agregada && !!l.pessoa?.nome && (l.direcao === "saida" || l.categoria?.tipo_de_entrada !== "alfa"),
  );
  const porChave = new Map<string, LinhaDoExtrato[]>();
  for (const l of candidatas) {
    const nome = normalizar(l.pessoa!.nome!);
    const k = `${l.direcao}|${l.valor_cents}|${nome}`;
    porChave.set(k, [...(porChave.get(k) ?? []), l]);
  }
  for (const ls of porChave.values()) {
    if (ls.length < 2) continue;
    ls.sort((a, b) => a.data.localeCompare(b.data));
    for (const l of ls) {
      const outras = ls.filter((o) => o !== l && Math.abs(diasDe(l.data, o.data)) <= 7);
      if (outras.length === 0) continue;
      const temPar = comPar.has(l.id) ? "tem par no banco" : ehDoMercadoPago(l.banco) ? "sem par no banco" : "banco que o painel não vê";
      mostrar(
        "dobra_na_planilha",
        l,
        `${temPar}; mesmo valor e fornecedor que ${outras.map((o) => `a linha ${o.conferencia.linha_da_planilha ?? "?"} (${o.banco ?? "sem banco"}, ${dia(o.data, ano)})`).join(" e ")}`,
      );
    }
  }

  // Outros bancos: Banco do Brasil (desde outubro, para conferir), Asaas, cartões dos sócios.
  const outros = new Map<string, OutroBanco>();
  for (const l of v.extrato) {
    if (!doMesInteiro(l) || ehDoMercadoPago(l.banco)) continue;
    const bb = ehBancoDoBrasil(l.banco);
    const agendada = l.situacao !== "registrada" || l.data > ate;
    if (bb && bbNaoUsado) mostrar("bb_nao_usado", l, agendada ? `agendada para ${dia(l.data, ano)}` : null);
    if (agendada) continue;
    if (!(bb && bbNaoUsado)) mostrar("banco_que_nao_ve", l);
    const nome = grupoDoBanco(l.banco);
    const o = outros.get(nome) ?? {
      nome,
      entrou: 0,
      saiu: 0,
      linhas: 0,
      nota: bb && bbNaoUsado ? "não é mais usado desde outubro: conferir o banco" : "sem extrato no painel: só a planilha",
    };
    if (l.direcao === "entrada") o.entrou += l.valor_cents;
    else o.saiu += l.valor_cents;
    o.linhas++;
    outros.set(nome, o);
  }
  if (itens.has("bb_nao_usado")) {
    const ls = item("bb_nao_usado").linhas;
    const parte = (f: (l: LinhaDaDiferenca) => boolean, um: string, varios: string) => {
      const xs = ls.filter(f);
      return xs.length ? `${xs.length} ${xs.length === 1 ? um : varios} (${reais(soma(xs))})` : null;
    };
    const fonte = new Map(v.extrato.map((l) => [l.id, l.fonte] as const));
    item("bb_nao_usado").detalhe = [
      parte((l) => !l.nota && l.direcao === "entrada", "entrada", "entradas"),
      parte((l) => !l.nota && l.direcao === "saida" && fonte.get(l.id) !== "planilha_obra", "saída", "saídas"),
      parte((l) => !l.nota && fonte.get(l.id) === "planilha_obra", "da obra", "da obra"),
      parte((l) => !!l.nota, "agendada", "agendadas"),
    ]
      .filter(Boolean)
      .join(" + ");
  }

  // Agendado: data depois de hoje no mês, ou linha vencida sem data de pagamento.
  for (const l of v.extrato) {
    if (!doMesInteiro(l) || !ehDoMercadoPago(l.banco) || ehLinhaAlfaDoMes(l)) continue;
    if (l.data > ate) mostrar("agendado", l, `para ${dia(l.data, ano)}`);
    else if (l.situacao === "prevista") mostrar("agendado", l, `venceu em ${dia(l.data, ano)} e não tem data de pagamento`);
  }

  // ── a conta fecha?
  const lado = (dir: Direcao, ls: LinhaDoExtrato[]) => {
    const xs = ls.filter((l) => l.direcao === dir);
    return { total: soma(xs), linhas: xs.length };
  };
  const bE = lado("entrada", banco);
  const bS = lado("saida", [...banco, ...faturas]);
  const pE = lado("entrada", planilha);
  const pS = lado("saida", planilha);
  const explicado = { entradas: 0, saidas: 0 };
  for (const x of itens.values()) {
    explicado.entradas += x.e;
    explicado.saidas += x.s;
  }
  const sem_explicacao = { entradas: bE.total - pE.total - explicado.entradas, saidas: bS.total - pS.total - explicado.saidas };

  const diferencas: Diferenca[] = [];
  for (const m of ORDEM) {
    const x = itens.get(m);
    if (!x || (x.linhas.length === 0 && !(m === "alfa_do_mes" && alfa))) continue;
    const base = MOTIVO[m];
    diferencas.push({
      motivo: m,
      titulo: m === "depois_da_planilha" ? `${base.titulo}${planilhaVaiAteTexto(vaiAte, ano)}` : base.titulo,
      o_que_fazer: x.o_que_fazer ?? base.o_que_fazer,
      tom: x.tom ?? base.tom,
      pede_acao: base.pede_acao,
      linhas: x.linhas,
      // No cartão, o valor é o da fatura paga (as compras são o detalhe dela); nos centavos, a soma das linhas não diz nada.
      valor_cents: m === "cartao_fatura" ? soma(faturas) : m === "centavos" ? 0 : soma(x.linhas),
      na_conta: x.conta ? { entradas: x.e, saidas: x.s } : null,
      detalhe: x.detalhe,
    });
  }

  const soNaPlanilha = itens.get("so_na_planilha")?.linhas.length ?? 0;
  return {
    mes,
    de,
    ate,
    planilha_vai_ate: vaiAte,
    mercado_pago: {
      entradas: { banco: bE.total, planilha: pE.total, linhas_banco: bE.linhas, linhas_planilha: pE.linhas },
      saidas: { banco: bS.total, planilha: pS.total, linhas_banco: bS.linhas, linhas_planilha: pS.linhas },
    },
    casou: { linhas: casouLinhas, valor_cents: casouValor },
    outros: [...outros.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    alfa,
    diferencas,
    sem_explicacao,
    da_certo: soNaPlanilha === 0 && sem_explicacao.entradas === 0 && sem_explicacao.saidas === 0 && alfa?.situacao !== "diferente" && alfa?.situacao !== "falta_a_linha",
    pendencias: diferencas.filter((d) => d.pede_acao).reduce((t, d) => t + d.linhas.length, 0),
  };
}

/** " (a planilha vai até 14/10)", ou com as duas datas quando Entradas e Saídas param em dias diferentes. */
function planilhaVaiAteTexto(v: { entradas: Data | null; saidas: Data | null }, ano: string): string {
  if (!v.entradas && !v.saidas) return "";
  if (v.entradas === v.saidas) return ` (a planilha vai até ${dia(v.entradas, ano)})`;
  return ` (Entradas vai até ${dia(v.entradas, ano)}; Saídas, até ${dia(v.saidas, ano)})`;
}

/** A frase do topo: dá certo ou não, e o que sobra para a Júlia. */
export function veredito(b: BancoXPlanilha): { tom: "bom" | "atencao"; texto: string } {
  const pend = b.pendencias > 0 ? ` Sobram ${b.pendencias} ${b.pendencias === 1 ? "linha" : "linhas"} para lançar, corrigir ou conferir.` : "";
  if (b.da_certo) {
    return { tom: "bom", texto: `Dá certo: todo real do Mercado Pago tem par na planilha ou um motivo explicado (atraso de lançamento, assinatura ALFA, data da fatura).${pend}` };
  }
  const soNaPlanilha = b.diferencas.find((d) => d.motivo === "so_na_planilha");
  const partes = [
    soNaPlanilha &&
      `${soNaPlanilha.linhas.length} ${soNaPlanilha.linhas.length === 1 ? "linha da planilha não aparece" : "linhas da planilha não aparecem"} no banco (${reais(soNaPlanilha.valor_cents)})`,
    b.alfa?.situacao === "diferente" && "a linha ALFA do mês não bate com a soma das liberações",
    b.alfa?.situacao === "falta_a_linha" && "falta a linha ALFA do mês",
    (b.sem_explicacao.entradas !== 0 || b.sem_explicacao.saidas !== 0) && "sobrou diferença sem motivo",
  ].filter(Boolean);
  return { tom: "atencao", texto: `Ainda não dá certo: ${partes.join("; ")}.${pend}` };
}
