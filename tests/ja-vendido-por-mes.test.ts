import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { CartaoJaVendido } from "@/components/PainelDeBordo";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { jaVendido } from "@/lib/visao/painel-de-bordo";
import type { LinhaDoExtrato, MotivoFora, SaldoDoMercadoPago } from "@/lib/visao/tipos";

/**
 * "Já vendido, cai depois" por MÊS da liberação (19/11/2026; contrato 2.7.0, coletor v19,
 * JA_VENDIDO_NO_PAINEL=1). A regra (ENVIO-DO-RETRATO.md, "PROPOSTA 2.7.0"): entradas do Mercado Pago com `liberado_em`,
 * fora as devolvidas pelo banco e as descartadas por gente, dia da liberação no fuso do escritório DEPOIS de hoje,
 * somadas por mês (líquido). A diferença para o `a_liberar_cents` do saldo é "a liberar sem data conhecida", nunca
 * espalhada pelos meses. Dados FALSOS.
 */

type Bruto = Record<string, unknown> & { versao_do_contrato: string; extrato: (Record<string, unknown> & { id: string; fonte: string; direcao: string })[] };

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

const SALDO = (a_liberar_cents: number | null, falha: string | null = null): SaldoDoMercadoPago => ({
  lido_em: falha ? null : "2026-11-19T14:59:00Z",
  falha_na_leitura: falha,
  disponivel_cents: falha ? null : 100_000,
  a_liberar_cents,
  total_cents: falha || a_liberar_cents === null ? null : 100_000 + a_liberar_cents,
});

/** O 2.0 de exemplo vestido de 2.x, com o saldo do Mercado Pago (o 2.4.0 em diante). */
function retrato(versao: string): Bruto {
  const r = structuredClone(exemplo2) as unknown as Bruto;
  r.versao_do_contrato = versao;
  r.saldo_do_mercado_pago = { ...SALDO(590_000), endpoint: "GET /users/{id}/mercadopago_account/balance" };
  return r;
}

const base = visao(retrato("2.4.0"));
let seq = 0;
function mp(liberado_em: string | null | undefined, valor_cents: number, x: Partial<LinhaDoExtrato> = {}): LinhaDoExtrato {
  seq++;
  const linha: LinhaDoExtrato = {
    id: `jv${seq}`,
    fonte: "mercado_pago",
    banco: "Mercado Pago",
    conta: "conta_corrente",
    data: "2026-11-01",
    data_no_caixa: "2026-11-01",
    ocorrido_em: "2026-11-01T13:00:00Z",
    direcao: "entrada",
    valor_cents,
    bruto_cents: null,
    taxa_cents: null,
    situacao: "lancada",
    natureza: "movimento",
    operacao: "cartao",
    descricao: "Pagamento recebido",
    categoria: null,
    pessoa: null,
    caso: null,
    conferencia: { situacao: "nao_conferido", por: null, em: null, par: null, linha_da_planilha: null, par_ids: [], lancamento: null },
    na_soma: true,
    motivo_fora: null,
    possivel_dobra_com: [],
    agregada: false,
    atribuicao: null,
    grupo: null,
    ...x,
  };
  if (liberado_em !== undefined) linha.liberado_em = liberado_em;
  return linha;
}
const fora = (motivo: MotivoFora): Partial<LinhaDoExtrato> => ({ na_soma: false, motivo_fora: motivo });

function com(extrato: LinhaDoExtrato[], saldo: SaldoDoMercadoPago | null = SALDO(590_000), hoje = "2026-11-19", versao = "2.7.0"): Visao {
  return { ...base, versao, hoje, extrato, saldo_do_mercado_pago: saldo };
}

// HOJE = 19/11. Cai em novembro (21/11, 30/11 e a virada: 01/12 às 02h UTC = 30/11 às 23h no escritório) e em
// dezembro (02/12, 17/12). O resto não entra na conta dos meses.
const CENARIO = () => [
  mp("2026-11-21T13:00:00Z", 30_000),
  mp("2026-11-30T13:00:00Z", 20_000),
  mp("2026-12-01T02:00:00Z", 1_500),
  mp("2026-12-02T13:00:00Z", 11_000),
  mp("2026-12-17T13:00:00Z", 9_000),
  mp("2026-11-19T13:00:00Z", 7_000), // libera hoje: já caiu
  mp("2026-11-14T13:00:00Z", 6_000), // já liberada
  mp(null, 5_000, { situacao: "pendente" }), // o hub não sabe a data
  mp("2026-12-05T13:00:00Z", 4_000, fora("removida_pelo_banco")),
  mp("2026-12-06T13:00:00Z", 3_000, fora("descartado_na_conferencia")),
  mp("2026-12-07T13:00:00Z", 2_000, { direcao: "saida" }),
  mp("2026-12-08T13:00:00Z", 1_000, { fonte: "pluggy_conta" }),
];

describe("2.7.0: o painel aceita o contrato novo (sem 422) e continua aceitando 2.4, 2.5 e 2.6", () => {
  for (const versao of ["2.4.0", "2.5.0", "2.6.0", "2.7.0"]) {
    it(`o ${versao} passa na validação do envio`, () => {
      expect(validarRetrato(retrato(versao)).ok).toBe(true);
    });
  }

  it("o 2.7.0 traz liberado_em até a visão, só nas entradas do Mercado Pago", () => {
    const r = retrato("2.7.0");
    const entradasMP = r.extrato.filter((t) => t.fonte === "mercado_pago" && t.direcao === "entrada");
    entradasMP[0]!.liberado_em = "2026-11-21T13:00:00Z";
    entradasMP[1]!.liberado_em = null;
    const pluggy = r.extrato.find((t) => t.fonte === "pluggy_conta")!;
    pluggy.liberado_em = "2026-11-22T13:00:00Z"; // fora do contrato: a visão não usa
    const v = visao(r);
    expect(v.extrato.find((l) => l.id === entradasMP[0]!.id)!.liberado_em).toBe("2026-11-21T13:00:00Z");
    expect(v.extrato.find((l) => l.id === entradasMP[1]!.id)!.liberado_em).toBeNull();
    expect(v.extrato.find((l) => l.id === pluggy.id)!.liberado_em ?? null).toBeNull();
  });

  it("liberado_em torto some (null) sem recusar o retrato", () => {
    const r = retrato("2.7.0");
    const e = r.extrato.find((t) => t.fonte === "mercado_pago" && t.direcao === "entrada")!;
    e.liberado_em = "amanhã";
    const v = visao(r);
    expect(v.extrato.find((l) => l.id === e.id)!.liberado_em).toBeNull();
  });

  it("sem o campo (2.4 a 2.6), a linha não tem liberado_em e o cartão fica só com o total", () => {
    const v = visao(retrato("2.6.0"));
    expect(v.extrato.every((l) => l.liberado_em === undefined)).toBe(true);
    const j = jaVendido(v);
    expect(j.com_data).toBe(false);
    expect(j.por_mes).toEqual([]);
    expect(j.a_liberar).toBe(590_000);
  });
});

describe("já vendido por mês da liberação (a régua do cartão)", () => {
  it("agrupa por mês do dia da liberação no fuso do escritório, só depois de hoje, com vendas, valor e primeiro/último dia", () => {
    const j = jaVendido(com(CENARIO()));
    expect(j.com_data).toBe(true);
    expect(j.por_mes).toEqual([
      { mes: "2026-11", ainda_neste_mes: true, vendas: 3, valor: 51_500, de: "2026-11-21", ate: "2026-11-30" },
      { mes: "2026-12", ainda_neste_mes: false, vendas: 2, valor: 20_000, de: "2026-12-02", ate: "2026-12-17" },
    ]);
    expect(j.soma_dos_meses).toBe(71_500);
  });

  it("a diferença para o saldo vira 'sem data conhecida' (nunca espalhada pelos meses)", () => {
    const j = jaVendido(com(CENARIO(), SALDO(590_000)));
    expect(j.sem_data).toBe(590_000 - 71_500);
    expect(j.a_mais).toBeNull();
    expect(j.conferido).toBe(true);
  });

  it("diferença de até R$ 1 não aparece (arredondamento)", () => {
    const j = jaVendido(com(CENARIO(), SALDO(71_600)));
    expect(j.sem_data).toBeNull();
    expect(j.a_mais).toBeNull();
  });

  it("os meses somando MAIS que o saldo: diz quanto a mais, sem esconder", () => {
    const j = jaVendido(com(CENARIO(), SALDO(50_000)));
    expect(j.sem_data).toBeNull();
    expect(j.a_mais).toBe(21_500);
  });

  it("saldo que falhou: mostra só os meses e diz que o total não foi conferido", () => {
    const j = jaVendido(com(CENARIO(), SALDO(null, "timeout")));
    expect(j.a_liberar).toBeNull();
    expect(j.conferido).toBe(false);
    expect(j.sem_data).toBeNull();
    expect(j.por_mes).toHaveLength(2);
  });

  it("o retrato 2.7.0 sem nenhuma venda a liberar no hub: sem meses, e o saldo inteiro fica sem data", () => {
    const j = jaVendido(com([mp("2026-11-14T13:00:00Z", 6_000)], SALDO(10_000)));
    expect(j.com_data).toBe(true);
    expect(j.por_mes).toEqual([]);
    expect(j.sem_data).toBe(10_000);
  });

  it("mês de outro ano leva o ano (dezembro → janeiro)", () => {
    const j = jaVendido(com([mp("2027-01-05T13:00:00Z", 1_000)], SALDO(1_000), "2026-12-20"));
    expect(j.por_mes).toEqual([{ mes: "2027-01", ainda_neste_mes: false, vendas: 1, valor: 1_000, de: "2027-01-05", ate: "2027-01-05" }]);
  });
});

describe("o cartão na tela", () => {
  const html = (v: Visao) => renderToStaticMarkup(createElement(CartaoJaVendido, { j: jaVendido(v) }));

  it("lista cada mês com vendas, dias e valor, e a parte sem data com o porquê", () => {
    const h = html(com(CENARIO(), SALDO(590_000)));
    expect(h).toContain("Cai ainda em novembro");
    expect(h).toContain("Cai em dezembro");
    expect(h).toContain("3 vendas");
    expect(h).toMatch(/21\/11 a 30\/11/);
    expect(h).toMatch(/02\/12 a 17\/12/);
    expect(h).toContain("515,00");
    expect(h).toContain("200,00");
    expect(h).toContain("A liberar sem data conhecida");
    expect(h).toContain("5.185,00");
    expect(h).toMatch(/captura|ainda não leu/);
    expect(h).toContain("5.900,00");
    expect(h).not.toContain("ainda não vem no retrato");
  });

  it("uma venda só: '1 venda' e o dia, sem 'de … a …'", () => {
    const h = html(com([mp("2026-12-10T13:00:00Z", 1_000)], SALDO(1_000)));
    expect(h).toContain("1 venda");
    expect(h).not.toContain("1 vendas");
    expect(h).toContain("10/12");
  });

  it("saldo que falhou: os meses e o aviso de que o total não foi conferido", () => {
    const h = html(com(CENARIO(), SALDO(null, "timeout")));
    expect(h).toContain("Cai ainda em novembro");
    expect(h).toMatch(/total não foi conferido/);
  });

  it("os meses somando mais que o saldo: a frase diz quanto", () => {
    const h = html(com(CENARIO(), SALDO(50_000)));
    expect(h).toMatch(/a mais que o saldo/);
    expect(h).toContain("215,00");
  });

  it("retrato antigo (sem a data): o total, e a frase de que a data chega com o 2.7", () => {
    const h = html(com([mp(undefined, 1_000)], SALDO(590_000), "2026-11-19", "2.6.0"));
    expect(h).toContain("5.900,00");
    expect(h).not.toContain("Cai ainda em");
    expect(h).toMatch(/2\.7/);
  });
});
