import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import exemploGrupo from "@/exemplo/retrato.exemplo-2.3-grupo.json";
import { SaldoAgora } from "@/components/SaldoAgora";
import { TaxaDoMercadoPago } from "@/components/TaxaDoMercadoPago";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { origemDaTaxa, taxaDoMes, taxaDoMesEAnterior } from "@/lib/visao/taxa-do-mercado-pago";

/**
 * Pedido da gestão (19/10): "Saldo agora" no topo do Caixa (Mercado Pago direto + contas do Pluggy, fatura aberta e
 * limite livre, com a hora) e a taxa do Mercado Pago como despesa (bruto, taxa, líquido) somada no mês. Contrato 2.4.0
 * (coletor v13, SALDO_NO_PAINEL=1): `saldo_do_mercado_pago` na raiz e `taxa_de` nas entradas do Mercado Pago.
 * Tudo aqui é FALSO (exemplo/retrato.exemplo-2.0.json).
 */

type Bruto = Record<string, unknown> & { extrato: (Record<string, unknown> & { id: string })[] };
const completo = () => structuredClone(exemplo2) as unknown as Bruto;
const SALDO_MP = {
  lido_em: "2026-10-16T19:55:07Z",
  falha_na_leitura: null,
  endpoint: "GET /users/{id}/mercadopago_account/balance",
  disponivel_cents: 1250000,
  a_liberar_cents: 294776,
  total_cents: 1544776,
};

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

/** O 2.0 de exemplo vestido de 2.4.0: saldo direto e a origem da taxa em cada recebimento do Mercado Pago. */
function retrato24(): Bruto {
  const r = completo();
  r.versao_do_contrato = "2.4.0";
  r.saldo_do_mercado_pago = { ...SALDO_MP };
  const origem: Record<string, string> = {
    mv_FALSO00000000007: "descricao_do_hub",
    mv_FALSO00000000009: "pendente",
    mv_FALSO00000000013: "sem_diferenca",
    mv_FALSO00000000050: "descricao_do_hub",
    mv_FALSO00000000046: "nao_medida",
  };
  for (const l of r.extrato) if (origem[l.id]) l.taxa_de = origem[l.id];
  return r;
}

describe("2.4.0: o painel aceita o contrato novo e continua aceitando o 2.3.0", () => {
  it("o 2.4.0 passa e traz o saldo direto e a origem da taxa", () => {
    const v = visao(retrato24());
    expect(v.versao).toBe("2.4.0");
    expect(v.saldo_do_mercado_pago).toEqual({
      lido_em: SALDO_MP.lido_em,
      falha_na_leitura: null,
      disponivel_cents: 1250000,
      a_liberar_cents: 294776,
      total_cents: 1544776,
    });
    expect(v.extrato.find((l) => l.id === "mv_FALSO00000000009")?.taxa_de).toBe("pendente");
  });

  it("o 2.3.0 do modo grupo e o 2.0 continuam passando, sem o saldo direto", () => {
    expect(visao(structuredClone(exemploGrupo)).saldo_do_mercado_pago).toBeNull();
    const v = visao(completo());
    expect(v.saldo_do_mercado_pago).toBeNull();
    expect(v.extrato.every((l) => l.taxa_de === null)).toBe(true);
  });

  it("bloco novo torto não recusa o retrato: some (null)", () => {
    const r = retrato24();
    r.saldo_do_mercado_pago = { disponivel_cents: "muito" };
    r.extrato.find((l) => l.id === "mv_FALSO00000000007")!.taxa_de = "chute";
    const v = visao(r);
    expect(v.saldo_do_mercado_pago).toBeNull();
    expect(v.extrato.find((l) => l.id === "mv_FALSO00000000007")?.taxa_de).toBeNull();
  });

  it("saldo direto com falha chega com os valores null e a frase", () => {
    const r = retrato24();
    r.saldo_do_mercado_pago = { ...SALDO_MP, lido_em: null, falha_na_leitura: "o Mercado Pago recusou a leitura do saldo (HTTP 403)", disponivel_cents: null, a_liberar_cents: null, total_cents: null };
    expect(visao(r).saldo_do_mercado_pago?.falha_na_leitura).toMatch(/HTTP 403/);
  });
});

describe("a taxa do Mercado Pago no mês", () => {
  it("soma bruto, taxa e líquido só dos medidos; o resto fica à parte", () => {
    const t = taxaDoMes(visao(completo()));
    expect(t.mes).toBe("2026-10");
    // Na soma do Caixa em outubro: 3 medidos (07, 13, 50), 1 pendente (09) e 4 liberações do Pluggy (46–49).
    // Fora: 10 (antes do início), 27 (removida), 28 (liberação do Pluggy depois do corte = espelho do 07).
    expect(t.recebimentos).toHaveLength(8);
    expect(t.medidos).toEqual({ n: 3, com_taxa: 2, bruto_cents: 190000, taxa_cents: 1942, liquido_cents: 188058 });
    expect(t.medidos.bruto_cents - t.medidos.taxa_cents).toBe(t.medidos.liquido_cents);
    expect(t.sem_medida).toEqual({ n: 5, liquido_cents: 171123, pendentes: 1, so_o_liquido: 4 });
    expect(t.percentual).toBe(1);
    expect(t.origem_do_coletor).toBe(false);
  });

  it("o exemplo do pedido: R$ 350 → R$ 332,57 tem R$ 17,43 de taxa, medida", () => {
    const t = taxaDoMes(visao(completo()));
    expect(t.recebimentos.find((r) => r.id === "mv_FALSO00000000007")).toMatchObject({
      bruto_cents: 35000,
      taxa_cents: 1743,
      liquido_cents: 33257,
      origem: "descricao_do_hub",
    });
  });

  it("pendente e liberação do Pluggy não mostram bruto nem taxa (nunca um zero que pareça medido)", () => {
    const t = taxaDoMes(visao(completo()));
    // No exemplo o pendente vem com bruto = valor e taxa 0: mesmo assim não é medido.
    expect(t.recebimentos.find((r) => r.id === "mv_FALSO00000000009")).toMatchObject({ bruto_cents: null, taxa_cents: null, origem: "pendente" });
    expect(t.recebimentos.find((r) => r.id === "mv_FALSO00000000046")).toMatchObject({ bruto_cents: null, taxa_cents: null, origem: "nao_medida" });
  });

  it("no 2.4.0 vale a origem que o coletor mandou", () => {
    const v = visao(retrato24());
    const t = taxaDoMes(v);
    expect(t.origem_do_coletor).toBe(true);
    expect(t.medidos).toEqual({ n: 3, com_taxa: 2, bruto_cents: 190000, taxa_cents: 1942, liquido_cents: 188058 });
    const l = v.extrato.find((x) => x.id === "mv_FALSO00000000013")!;
    expect(origemDaTaxa({ ...l, taxa_de: "nao_medida" })).toBe("nao_medida");
  });

  it("o mês anterior sai separado (e vazio quando não há recebimento na soma)", () => {
    const { atual, anterior } = taxaDoMesEAnterior(visao(completo()));
    expect(atual.mes).toBe("2026-10");
    expect(anterior.mes).toBe("2026-09");
    expect(anterior.recebimentos).toHaveLength(0);
  });
});

describe("as telas (HTML do servidor)", () => {
  it("Saldo agora: Mercado Pago direto, conta e cartão do Pluggy com fatura aberta e limite livre, com a hora", () => {
    const html = renderToStaticMarkup(createElement(SaldoAgora, { v: visao(retrato24()) }));
    expect(html).toContain("Saldo agora");
    expect(html).toContain("Mercado Pago · conta (direto)");
    expect(html).toContain("12.500,00");
    expect(html).toContain("a liberar R$");
    expect(html).toContain("Lido no Mercado Pago em 16/10 às 16:55");
    expect(html).toContain("Mercado Pago · conta (Pluggy)");
    expect(html).toContain("Fatura aberta");
    expect(html).toContain("Limite livre");
    expect(html).toContain("14.012,35");
    expect(html).toContain("Não some os dois");
  });

  it("Saldo agora sem o 2.4.0: só o Pluggy, sem o aviso de mesma conta", () => {
    const html = renderToStaticMarkup(createElement(SaldoAgora, { v: visao(completo()) }));
    expect(html).not.toContain("(direto)");
    expect(html).not.toContain("Não some os dois");
    expect(html).toContain("Limite livre");
  });

  // Ensaio da VPS (20/10): o token não lê o saldo do Mercado Pago (HTTP 403). O saldo da conta vem pelo Pluggy.
  const FALHA_403 = { ...SALDO_MP, lido_em: null, falha_na_leitura: "o Mercado Pago recusou a leitura do saldo (HTTP 403)", disponivel_cents: null, a_liberar_cents: null, total_cents: null };

  it("Saldo agora com o saldo direto em falha (403): só diz indisponível, sem cartão nem zero, e mantém o Pluggy", () => {
    const r = retrato24();
    r.saldo_do_mercado_pago = { ...FALHA_403 };
    const html = renderToStaticMarkup(createElement(SaldoAgora, { v: visao(r) }));
    expect(html).toContain("Saldo do Mercado Pago direto: indisponível.");
    expect(html).not.toContain("(direto)</p>");
    expect(html).not.toContain("R$\u00a00,00");
    expect(html).not.toContain("Não some os dois");
    // O Pluggy: conta com saldo; cartão com fatura aberta, limite livre e vencimento.
    expect(html).toContain("Mercado Pago · conta (Pluggy)");
    expect(html).toContain("Fatura aberta");
    expect(html).toContain("Limite livre");
    expect(html).toContain("vence ");
  });

  it("saldo direto sem falha mas sem o disponível também é indisponível (nunca um zero)", () => {
    const r = retrato24();
    r.saldo_do_mercado_pago = { ...SALDO_MP, disponivel_cents: null };
    const html = renderToStaticMarkup(createElement(SaldoAgora, { v: visao(r) }));
    expect(html).toContain("indisponível");
    expect(html).not.toContain("(direto)</p>");
  });

  it("saldo direto em falha e sem o Pluggy: a seção diz que não leu, sem número nenhum", () => {
    const r = retrato24();
    r.saldo_do_mercado_pago = { ...FALHA_403 };
    r.saldos = null;
    const html = renderToStaticMarkup(createElement(SaldoAgora, { v: visao(r) }));
    expect(html).toContain("O coletor não conseguiu ler o saldo nesta rodada");
    expect(html).not.toContain("R$");
  });

  it("Taxa do Mercado Pago: os três números, o que ficou fora e cada recebimento", () => {
    const html = renderToStaticMarkup(createElement(TaxaDoMercadoPago, { v: visao(retrato24()) }));
    expect(html).toContain("Taxa do Mercado Pago em outubro de 2026");
    expect(html).toContain("Taxa medida (despesa)");
    expect(html).toContain("19,42");
    expect(html).toContain("1.900,00");
    expect(html).toContain("1.880,58");
    expect(html).toContain(">5</span> recebimentos sem taxa medida");
    expect(html).toContain("Ver cada recebimento (8)");
    expect(html).toContain("− R$\u00a017,43");
    expect(html).not.toContain("painel deduziu");
  });

  it("mês com taxa parcial: bruto R$ 15.450,00, taxa R$ 103,45 e 27 sem taxa medida — a tela diz que a taxa é parcial", () => {
    const r = retrato24();
    const base = r.extrato.find((l) => l.id === "mv_FALSO00000000007")!;
    const lib = r.extrato.find((l) => l.id === "mv_FALSO00000000046")!;
    const medidos = [
      [800000, 5600, "descricao_do_hub"],
      [650000, 4745, "descricao_do_hub"],
      [95000, 0, "sem_diferenca"],
    ] as const;
    r.extrato = [
      ...medidos.map(([bruto, taxa, origem], i) => ({ ...base, id: `mv_OUT${i}`, valor_cents: bruto - taxa, bruto_cents: bruto, taxa_cents: taxa, taxa_de: origem })),
      ...Array.from({ length: 27 }, (_, i) => ({ ...lib, id: `mv_OUTSEM${i}`, taxa_de: "nao_medida" })),
    ];
    const v = visao(r);
    const t = taxaDoMes(v);
    expect(t.medidos).toMatchObject({ n: 3, bruto_cents: 1545000, taxa_cents: 10345 });
    expect(t.sem_medida.n).toBe(27);
    const html = renderToStaticMarkup(createElement(TaxaDoMercadoPago, { v }));
    expect(html).toContain("15.450,00");
    expect(html).toContain("103,45");
    expect(html).toContain("Taxa medida (despesa)");
    expect(html).toContain("Parte da taxa não foi medida.");
    expect(html).toContain(">27</span> recebimentos sem taxa medida");
    expect(html).toContain("A taxa real do mês pode ser maior.");
  });
});
