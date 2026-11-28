import { describe, expect, it } from "vitest";
import exemplo1 from "@/exemplo/retrato.exemplo.json";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { calcularAgora } from "@/lib/visao/contas";
import { bancoXPlanilha } from "@/lib/visao/diferencas";
import { lancadoXNaoLancado, vencimentoDaCompra, type LancadoXNaoLancado } from "@/lib/visao/nao-lancado";
import { aplicarRegua, DO_BANCO } from "@/lib/visao/regua-da-planilha";
import type { FonteDaLinha, LinhaDoExtrato, Saldos } from "@/lib/visao/tipos";

/** Lançado na planilha × passou no banco e ainda não foi lançado (19/10/2026). Dados FALSOS. */

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

const base = visao(exemplo2);

let seq = 0;
/** Uma linha da Visão. Do banco: Pix, não conferida. Da planilha: lançada, banco Mercado Pago, na soma. */
function l(fonte: FonteDaLinha, data: string, valor_cents: number, direcao: "entrada" | "saida", x: Partial<LinhaDoExtrato> = {}): LinhaDoExtrato {
  const doBanco = DO_BANCO.has(fonte);
  seq++;
  return {
    id: `t${seq}`,
    fonte,
    banco: "Mercado Pago",
    conta: fonte === "pluggy_cartao" ? "cartao_credito" : doBanco ? "conta_corrente" : null,
    data,
    data_no_caixa: data,
    ocorrido_em: null,
    direcao,
    valor_cents,
    bruto_cents: null,
    taxa_cents: null,
    situacao: doBanco ? "lancada" : "registrada",
    natureza: "movimento",
    operacao: fonte === "pluggy_cartao" ? "cartao" : doBanco ? "pix" : null,
    descricao: "linha de teste",
    categoria: null,
    pessoa: null,
    caso: null,
    conferencia: { situacao: doBanco ? "nao_conferido" : "conferido", por: null, em: null, par: null, linha_da_planilha: doBanco ? null : 1000 + seq, par_ids: [], lancamento: null },
    na_soma: true,
    motivo_fora: null,
    possivel_dobra_com: [],
    agregada: false,
    atribuicao: null,
    grupo: null,
    ...x,
  };
}

/** O coletor achou o par: a linha do banco conferida e a da planilha como espelho, fora da soma. */
function espelho(banco: LinhaDoExtrato, planilha: LinhaDoExtrato): [LinhaDoExtrato, LinhaDoExtrato] {
  return [
    { ...banco, conferencia: { ...banco.conferencia, situacao: "conferido", por: "planilha", par: "casou", par_ids: [planilha.id] } },
    { ...planilha, na_soma: false, motivo_fora: "espelho_do_banco", conferencia: { ...planilha.conferencia, par: "casou", par_ids: [banco.id] } },
  ];
}

const cartaoVence = (vencimento: string): Saldos => ({
  lido_em: null,
  falha_na_leitura: null,
  contas: [
    {
      id: "c1",
      tipo: "cartao_credito",
      nome: "Cartão",
      saldo_cents: 0,
      investido_cents: null,
      cartao: { fatura_aberta_cents: 0, limite_total_cents: null, limite_disponivel_cents: null, vencimento, pagamento_minimo_cents: null },
      atualizado_pelo_banco_em: null,
    },
  ],
});

function mes(hoje: string, extrato: LinhaDoExtrato[], saldos: Saldos | null = null) {
  const v: Visao = { ...base, hoje, saldos, extrato: aplicarRegua(extrato, hoje) };
  return { v, r: lancadoXNaoLancado(v) };
}

/** A conta fecha: cada real do Entrou/Saiu da tela cai num lugar só. */
function fecha(v: Visao, r: LancadoXNaoLancado) {
  const a = calcularAgora(v);
  expect(r.entradas.total.valor_cents).toBe(a.mes.entradas);
  expect(r.saidas.total.valor_cents).toBe(a.mes.saidas);
  for (const lado of [r.entradas, r.saidas]) {
    const partes = [lado.lancado, lado.falta_lancar, lado.alfa_do_fim_do_mes, lado.em_dobro];
    expect(partes.reduce((t, p) => t + p.valor_cents, 0)).toBe(lado.total.valor_cents);
    expect(partes.reduce((t, p) => t + p.linhas, 0)).toBe(lado.total.linhas);
  }
}

describe("Pix não lançado: o lote de 7 dias da Júlia", () => {
  const lancado = espelho(l("mercado_pago", "2026-10-02", 50000, "entrada"), l("planilha_entradas", "2026-10-02", 50000, "entrada"));
  const recente = l("mercado_pago", "2026-10-15", 150000, "entrada");
  const antigo = l("mercado_pago", "2026-10-05", 30000, "entrada");
  const saiu = l("pluggy_conta", "2026-10-14", 80000, "saida");
  const bb = l("planilha_saidas", "2026-10-03", 45000, "saida", { banco: "Banco do Brasil" });
  const setembro = l("mercado_pago", "2026-09-28", 99900, "entrada");
  const { v, r } = mes("2026-10-19", [...lancado, recente, antigo, saiu, bb, setembro]);

  it("separa o lançado do que falta lançar, e a soma fecha com o Entrou/Saiu da tela", () => {
    fecha(v, r);
    expect(r.entradas).toMatchObject({
      total: { valor_cents: 230000, linhas: 3 },
      lancado: { valor_cents: 50000, linhas: 1 },
      falta_lancar: { valor_cents: 180000, linhas: 2, atrasadas: 1, valor_atrasado: 30000 },
    });
    // A saída do Banco do Brasil só existe na planilha: está lançada.
    expect(r.saidas).toMatchObject({ lancado: { valor_cents: 45000 }, falta_lancar: { valor_cents: 80000, linhas: 1, atrasadas: 0 } });
  });

  it("a lista: atrasado primeiro, com data, valor e meio; o de setembro não entra", () => {
    expect(r.faltam.map((f) => [f.data, f.valor_cents, f.meio, f.lancar_ate, f.atrasado])).toEqual([
      ["2026-10-05", 30000, "pix", "2026-10-12", true],
      ["2026-10-14", 80000, "pix", "2026-10-21", false],
      ["2026-10-15", 150000, "pix", "2026-10-22", false],
    ]);
    expect(r.faltam.some((f) => f.id === setembro.id)).toBe(false);
  });

  it("sem nome de pessoa nem descrição na lista", () => {
    const comNome = mes("2026-10-19", [l("mercado_pago", "2026-10-15", 1000, "entrada", { pessoa: { papel: "pagador", nome: "Fulano de Tal", cliente_id: null, como_ligou: null } })]);
    const [f] = comNome.r.faltam;
    expect(Object.keys(f!).sort()).toEqual(["atrasado", "data", "direcao", "fonte", "id", "lancar_ate", "meio", "valor_cents", "vencimento"]);
    expect(JSON.stringify(f)).not.toContain("Fulano");
  });

  it("quando a Júlia lança, a linha passa para o lado do lançado (a régua acha o par a até 3 dias)", () => {
    const depois = mes("2026-10-19", [antigo, l("planilha_entradas", "2026-10-07", 30000, "entrada", { na_soma: false, motivo_fora: "espelho_do_banco" })]);
    expect(depois.r.entradas.lancado.valor_cents).toBe(30000);
    expect(depois.r.faltam).toEqual([]);
  });
});

describe("ALFA no fim do mês: as liberações esperam a linha do último dia", () => {
  const liberacoes = [
    l("pluggy_conta", "2026-10-03", 9602, "entrada", { operacao: "liberacao_mp" }),
    l("pluggy_conta", "2026-10-09", 4801, "entrada", { operacao: "liberacao_mp" }),
    l("mercado_pago", "2026-09-25", 4801, "entrada", { operacao: "cartao", data_no_caixa: "2026-10-14" }),
  ];

  it("até 31/10 não é atraso: ficam separadas, fora da lista do que falta", () => {
    const { v, r } = mes("2026-10-19", liberacoes);
    fecha(v, r);
    expect(r.alfa_lancar_em).toBe("2026-10-31");
    expect(r.entradas.alfa_do_fim_do_mes).toEqual({ valor_cents: 19204, linhas: 3 });
    expect(r.entradas.falta_lancar.linhas).toBe(0);
    expect(r.faltam).toEqual([]);
  });

  it("em 31/10 a linha \"ALFA Mercado Pago\" com a soma confere todas: viram lançado", () => {
    const linhaAlfa = l("planilha_entradas", "2026-10-31", 19204, "entrada", { descricao: "ALFA · cartão do mês (Mercado Pago)", na_soma: false, motivo_fora: "espelho_do_banco" });
    const { v, r } = mes("2026-10-31", [...liberacoes, linhaAlfa]);
    fecha(v, r);
    expect(r.entradas.lancado).toEqual({ valor_cents: 19204, linhas: 3 });
    expect(r.entradas.alfa_do_fim_do_mes.linhas).toBe(0);
  });

  it("se a linha do mês ficou na soma junto com as liberações, ela é o mesmo dinheiro: em dobro, não lançado de novo", () => {
    const linhaAlfa = l("planilha_entradas", "2026-10-31", 19204, "entrada", { descricao: "ALFA · cartão do mês (Mercado Pago)" });
    const { v, r } = mes("2026-10-31", [...liberacoes, linhaAlfa]);
    fecha(v, r);
    expect(r.entradas.lancado.valor_cents).toBe(19204);
    expect(r.entradas.em_dobro).toEqual({ valor_cents: 19204, linhas: 1 });
    expect(r.onde.get(linhaAlfa.id)).toBe("em_dobro");
  });
});

describe("cartão pelo vencimento da fatura", () => {
  it("o vencimento da compra: a fatura que fecha pelo menos 10 dias depois", () => {
    expect(vencimentoDaCompra("2026-10-12", 7)).toBe("2026-11-07");
    expect(vencimentoDaCompra("2026-10-25", 7)).toBe("2026-11-07");
    expect(vencimentoDaCompra("2026-10-29", 7)).toBe("2026-12-07");
    expect(vencimentoDaCompra("2026-01-25", 31)).toBe("2026-02-28");
  });

  it("compra do mês sem linha: falta lançar, mas no prazo até o vencimento + 7", () => {
    const compra = l("pluggy_cartao", "2026-10-12", 25000, "saida");
    const { v, r } = mes("2026-10-19", [compra], cartaoVence("2026-11-07"));
    fecha(v, r);
    expect(r.faltam).toEqual([
      { id: compra.id, data: "2026-10-12", direcao: "saida", valor_cents: 25000, meio: "cartao", fonte: "Pluggy", vencimento: "2026-11-07", lancar_ate: "2026-11-14", atrasado: false },
    ]);
    expect(r.saidas.falta_lancar.atrasadas).toBe(0);
  });

  it("a linha da planilha no vencimento (até 40 dias depois) confere a compra", () => {
    const compra = l("pluggy_cartao", "2026-10-02", 32637, "saida");
    const naFatura = l("planilha_saidas", "2026-11-07", 32637, "saida", { na_soma: false, motivo_fora: "espelho_do_banco" });
    const { v, r } = mes("2026-10-19", [compra, naFatura], cartaoVence("2026-11-07"));
    fecha(v, r);
    expect(r.saidas.lancado).toEqual({ valor_cents: 32637, linhas: 1 });
    expect(r.faltam).toEqual([]);
  });

  it("linha lançada no vencimento deste mês e compra os dois na soma: a linha é o mesmo dinheiro (em dobro)", () => {
    const compra = l("pluggy_cartao", "2026-10-01", 12000, "saida");
    const naFatura = l("planilha_saidas", "2026-10-07", 12000, "saida");
    const { v, r } = mes("2026-10-19", [compra, naFatura], cartaoVence("2026-11-07"));
    fecha(v, r);
    expect(r.onde.get(compra.id)).toBe("lancado");
    expect(r.onde.get(naFatura.id)).toBe("em_dobro");
  });

  it("sem o dia do vencimento (sem saldo e sem compra conferida): o prazo é o da régua, 40 dias + 7", () => {
    const { r } = mes("2026-10-19", [l("pluggy_cartao", "2026-10-12", 25000, "saida")]);
    expect(r.faltam[0]).toMatchObject({ vencimento: null, lancar_ate: "2026-11-28", atrasado: false });
  });
});

describe("a dobra Mercado Pago × Pluggy", () => {
  it("entrada: o mesmo Pix pelos dois, nenhum lançado — falta lançar UMA vez, pelo Mercado Pago", () => {
    const mp = l("mercado_pago", "2026-10-06", 150000, "entrada");
    const pluggy = l("pluggy_conta", "2026-10-06", 150000, "entrada", { operacao: "transferencia" });
    mp.possivel_dobra_com = [pluggy.id];
    pluggy.possivel_dobra_com = [mp.id];
    const { v, r } = mes("2026-10-19", [pluggy, mp]);
    fecha(v, r);
    expect(r.entradas.total.valor_cents).toBe(300000);
    expect(r.entradas.falta_lancar).toMatchObject({ valor_cents: 150000, linhas: 1 });
    expect(r.entradas.em_dobro).toEqual({ valor_cents: 150000, linhas: 1 });
    expect(r.faltam.map((f) => [f.id, f.fonte])).toEqual([[mp.id, "Mercado Pago"]]);
  });

  it("saída: vale a do Pluggy", () => {
    const mp = l("mercado_pago", "2026-10-14", 80000, "saida");
    const pluggy = l("pluggy_conta", "2026-10-14", 80000, "saida");
    mp.possivel_dobra_com = [pluggy.id];
    pluggy.possivel_dobra_com = [mp.id];
    const { r } = mes("2026-10-19", [mp, pluggy]);
    expect(r.faltam.map((f) => [f.id, f.fonte])).toEqual([[pluggy.id, "Pluggy"]]);
    expect(r.onde.get(mp.id)).toBe("em_dobro");
  });

  it("uma já lançada: a repetida do Pluggy não aparece como falta (o mês não parece atrasado)", () => {
    const [mp, planilha] = espelho(l("mercado_pago", "2026-10-05", 150000, "entrada"), l("planilha_entradas", "2026-10-05", 150000, "entrada"));
    const pluggy = l("pluggy_conta", "2026-10-05", 150000, "entrada", { operacao: "transferencia", possivel_dobra_com: [mp.id] });
    mp.possivel_dobra_com = [pluggy.id];
    const { v, r } = mes("2026-10-19", [mp, planilha, pluggy]);
    fecha(v, r);
    expect(r.entradas.lancado.valor_cents).toBe(150000);
    expect(r.entradas.em_dobro.valor_cents).toBe(150000);
    expect(r.faltam).toEqual([]);
  });
});

describe("lançada com outra data (a aba Diferenças pede para corrigir a data)", () => {
  it("a linha da planilha no mesmo mês: o Pix do banco é o mesmo dinheiro, não falta lançar", () => {
    const pix = l("pluggy_conta", "2026-10-01", 31240, "saida");
    const planilha = l("planilha_saidas", "2026-10-06", 31240, "saida");
    const { v, r } = mes("2026-10-19", [pix, planilha]);
    fecha(v, r);
    expect(r.onde.get(pix.id)).toBe("em_dobro");
    expect(r.onde.get(planilha.id)).toBe("lancado");
    expect(r.faltam).toEqual([]);
  });

  it("a linha da planilha no mês anterior já conta em setembro: é outro pagamento, o Pix falta lançar (BI × painel, 20/10)", () => {
    const pix = l("pluggy_conta", "2026-10-02", 31240, "saida");
    const planilha = l("planilha_saidas", "2026-09-26", 31240, "saida");
    const { v, r } = mes("2026-10-19", [pix, planilha]);
    fecha(v, r);
    expect(r.onde.get(pix.id)).toBe("falta_lancar");
    expect(r.saidas.total.linhas).toBe(1);
  });
});

describe("os exemplos FALSOS do contrato", () => {
  it("2.0 (16/10): a conta fecha e a lista bate com \"falta lançar\" + \"depois da última data\" da aba Diferenças", () => {
    const r = lancadoXNaoLancado(base);
    fecha(base, r);
    const b = bancoXPlanilha(base);
    const naAba = b.diferencas.filter((d) => d.motivo === "falta_lancar" || d.motivo === "depois_da_planilha").flatMap((d) => d.linhas.map((x) => x.id));
    expect(r.faltam.map((f) => f.id).sort()).toEqual(naAba.sort());
    expect(r.faltam.map((f) => [f.data, f.valor_cents, f.atrasado])).toEqual([
      ["2026-10-08", 35000, true],
      ["2026-10-15", 80000, false],
      ["2026-10-16", 150000, false],
    ]);
    expect(r.entradas.alfa_do_fim_do_mes).toEqual({ valor_cents: 25924, linhas: 5 });
    // A entrada do Pluggy repetida pelo Mercado Pago (já lançado) não é falta.
    expect(r.onde.get("mv_FALSO00000000012")).toBe("em_dobro");
  });

  it("1.x: a conta fecha também", () => {
    const v = visao(exemplo1);
    fecha(v, lancadoXNaoLancado(v));
  });
});
