import { describe, expect, it } from "vitest";
import { analisar } from "./index";
import { confiancaDoItem, deRetrato, type Retrato } from "./de-retrato";
import exemplo from "./__teste__/retrato.exemplo.json";
import { PROIBIDAS_NA_INSTRUCAO, umaFrase } from "./__teste__/frases";

/** Cópia do retrato.exemplo.json do Dados (dados FALSOS). */
const RETRATO = exemplo as unknown as Retrato;

describe("deRetrato — tradução do retrato do coletor", () => {
  const e = deRetrato(RETRATO);

  it("recusa versão maior do contrato", () => {
    expect(() => deRetrato({ ...RETRATO, versao_do_contrato: "2.0.0" })).toThrow(/não suportada/);
  });

  it("a_receber vira recebível com a confiança do coletor; sem vencimento → referência + 5 dias (estimado)", () => {
    const r = e.recebiveis.find((x) => x.id === "ar_EXEMPLO0002")!;
    expect(r).toMatchObject({
      origem: "contrato", confianca: "provavel", vencimento: "2026-10-06", vencimento_estimado: true,
      valor_centavos: 450_000, pago_centavos: 150_000, sem_entrada: true, caso_em_andamento: true,
      responsavel: "Advogado Exemplo 2", area: "Imobiliário",
    });
  });

  it("dedução nunca é certa: 'certo' numa dedução vira 'provavel'; registrado é sempre certo", () => {
    const base = RETRATO.a_receber[0]!;
    expect(confiancaDoItem({ ...base, tipo_de_informacao: "deducao", confianca: "certo" })).toBe("provavel");
    expect(confiancaDoItem({ ...base, tipo_de_informacao: "deducao", confianca: "palpite" })).toBe("palpite");
    expect(confiancaDoItem({ ...base, tipo_de_informacao: "registrado", confianca: "certo" })).toBe("certo");
    // retrato 1.0.0 (sem o campo): cruzamento de contrato é dedução
    const { tipo_de_informacao: _t, ...semCampo } = { ...base, origem: "contrato_ganho_sem_entrada" as const, confianca: "certo" as const };
    expect(confiancaDoItem(semCampo)).toBe("provavel");
  });

  it("consulta sem valor usa o valor de referência (R$ 350) e, se já entrou, sai da cobrança", () => {
    const r = e.recebiveis.find((x) => x.id === "ar_EXEMPLO0004")!;
    expect(r).toMatchObject({ valor_centavos: 35_000, valor_estimado: true, pago_centavos: 35_000, confianca: "palpite" });
  });

  it("planilha: só as linhas JÁ recebidas viram recebível pago (as sem recebimento vêm do a_receber)", () => {
    const daPlanilha = e.recebiveis.filter((x) => x.id.startsWith("pl_"));
    expect(daPlanilha.map((x) => x.id).sort()).toEqual(
      ["pl_EXEMPLOE001", "pl_EXEMPLOE002", "pl_EXEMPLOE003", "pl_EXEMPLOE004"],
    );
    for (const x of daPlanilha) expect(x.pago_centavos).toBe(x.valor_centavos);
  });

  it("movimentos: fora do caixa = descartado, rascunho do hub = rascunho, fatura = transferência", () => {
    const m = Object.fromEntries(e.movimentos.map((x) => [x.id, x]));
    expect(m["mv_EXEMPLO0004"]!.estado).toBe("descartado");
    expect(m["mv_EXEMPLO0003"]!.estado).toBe("rascunho");
    expect(m["mv_EXEMPLO0006"]!.estado).toBe("pendente");
    expect(m["mv_EXEMPLO0007"]!.tipo).toBe("transferencia");
    expect(m["mv_EXEMPLO0002"]!.data).toBe("2026-10-14"); // data_no_caixa do MP
  });

  it("despesas vêm da planilha (conta = categoria) e contratos vêm dos casos ganhos", () => {
    expect(e.despesas!.find((d) => d.id === "pl_EXEMPLOS003")).toMatchObject({ categoria: "Aluguel", data: "2026-10-10" });
    expect(e.contratos.map((c) => [c.id, c.assinado_em, c.valor_total_centavos])).toEqual([
      ["cs_EXEMPLO0B01", "2026-10-01", 450_000],
      ["cs_EXEMPLO0C01", "2026-09-10", 300_000],
    ]);
  });

  it("não traz nenhum campo de dado pessoal proibido", () => {
    const texto = JSON.stringify(e);
    expect(texto).not.toMatch(/cpf|cnpj|endereco|e-?mail/i);
    for (const r of e.recebiveis) if (r.telefone_final) expect(r.telefone_final).toMatch(/^\d{4}$/);
  });
});

describe("analisar(deRetrato(exemplo)) — o que o Painel vai mostrar", () => {
  const a = analisar(deRetrato(RETRATO));
  const alerta = (id: string) => a.o_que_melhorar.alertas.find((x) => x.id === id);
  const ind = (id: string) => a.o_que_melhorar.indicadores.find((x) => x.id === id)!;

  it("hoje = 15/10 (02:05 UTC do dia 16 é 23:05 de 15 no fuso do escritório)", () => {
    expect(a.hoje).toBe("2026-10-15");
  });

  it("fila: contrato provável vai para CONFERIR com o advogado; mensalidade registrada vencida há 14 dias → ligar", () => {
    expect(a.quem_cobrar.map((c) => [c.cliente_id, c.acao.etapa, c.confianca])).toEqual([
      ["cl_EXEMPLOBBBB", "conferir", "provavel"],
      ["cl_EXEMPLODDDD", "ligar", "certo"],
    ]);
    const b = a.quem_cobrar[0]!;
    expect(b.acao.quem).toBe("advogado_do_caso");
    expect(b.acao.frase).toContain("R$ 3.000,00"); // só o valor incerto, não a parcela certa futura
    expect(b.responsavel).toBe("Advogado Exemplo 2");
  });

  it("indicadores: inadimplência, vencido registrado e ticket por área", () => {
    expect(ind("inadimplencia")).toMatchObject({ valor_texto: "9,0%", situacao: "atencao" });
    expect(ind("vencido_total").valor).toBe(120_000);
    expect(ind("ticket_por_area").detalhe!.map((d) => d.rotulo)).toEqual(["Imobiliário", "Educacional"]);
  });

  it("dobra já descartada na conferência NÃO vira alerta", () => {
    expect(alerta("possiveis_dobras")).toBeUndefined();
  });

  it("Pluggy conta + cartão parados viram UM alerta crítico; fonte não ligada não vira alerta", () => {
    const p = alerta("fonte_parada:pluggy")!;
    expect(p.gravidade).toBe("critico");
    expect(p.refs.sort()).toEqual(["pluggy_cartao", "pluggy_conta"]);
    expect(p.frase).toContain("desde 11/10");
    expect(alerta("fonte_parada:zapsign")).toBeUndefined();
    expect(alerta("fonte_parada:moskit")).toBeUndefined();
  });

  it("avisos da Central e rascunhos parados aparecem", () => {
    expect(alerta("avisos_abertos:fin_comprovante_sem_par")).toMatchObject({ quantidade: 4, gravidade: "atencao" });
    expect(alerta("rascunhos_parados")).toMatchObject({ quantidade: 2 });
  });

  it("todo texto do exemplo: UMA frase e sem instrução constrangedora", () => {
    const frases = [
      ...a.quem_cobrar.map((c) => c.acao.frase),
      ...a.o_que_melhorar.alertas.map((x) => x.frase),
      ...a.o_que_melhorar.indicadores.map((x) => x.frase),
    ];
    for (const f of frases) {
      expect(umaFrase(f), f).toBe(true);
      for (const re of PROIBIDAS_NA_INSTRUCAO) expect(f, String(re)).not.toMatch(re);
    }
  });
});

describe("Drive (1.3.0) — parcela N de M deduzida do Drive", () => {
  const ITEM_DO_DRIVE: Retrato["a_receber"][number] = {
    id: "ar_EXEMPLODRV1",
    cliente_id: "cl_EXEMPLOCCCC",
    caso_id: null,
    origem: "drive_parcela_n_de_m",
    tipo_de_informacao: "deducao",
    rotulo: "Parcela 3 de 6 — Honorários (Drive)",
    valor_cents: 80_000,
    ja_recebido_cents: 0,
    vencimento: null,
    referencia_em: "2026-10-10",
    confianca: "provavel",
    evidencias: [
      "Drive, 1.Júlia › 09/2026 › Entradas: comprovante da parcela 2 de 6 (10/09).",
      "Faltam 4 parcelas de R$ 800,00; a próxima seria por volta de 10/10.",
      "Nenhum pagamento com este nome (ou parecido) depois disso, na planilha nem no extrato.",
      "Dedução pelo nome do arquivo: o vencimento real não está escrito em lugar nenhum.",
    ],
  };
  const FONTE_DO_DRIVE: Retrato["fontes"][number] = {
    id: "drive_financeiro",
    nome: "Drive do Financeiro (1.Júlia)",
    situacao: "atrasada",
    ultima_leitura_em: "2026-10-16T02:00:00Z",
    ultimo_dado_em: "2026-10-01",
    esperado_a_cada_horas: 168,
    observacao: null,
  };
  const comDrive: Retrato = {
    ...RETRATO,
    versao_do_contrato: "1.3.0",
    a_receber: [...RETRATO.a_receber, ITEM_DO_DRIVE],
    fontes: [...RETRATO.fontes, FONTE_DO_DRIVE],
  };

  it("vira honorário DEDUZIDO, com a referência como vencimento ESTIMADO (sem somar prazo)", () => {
    const r = deRetrato(comDrive).recebiveis.find((x) => x.id === "ar_EXEMPLODRV1")!;
    expect(r).toMatchObject({
      origem: "honorario", confianca: "provavel", deducao_do_drive: "parcela",
      vencimento: "2026-10-10", vencimento_estimado: true, valor_centavos: 80_000, valor_estimado: false,
    });
    expect(r.evidencias).toHaveLength(4);
  });

  it("Quem cobrar: 'Conferir antes de cobrar', nunca contato direto, com as evidências do Drive", () => {
    const a = analisar(deRetrato(comDrive));
    const c = a.quem_cobrar.find((x) => x.cliente_id === "cl_EXEMPLOCCCC")!;
    expect(c.acao.etapa).toBe("conferir");
    expect(c.acao.titulo).toBe("Conferir antes de cobrar");
    expect(c.acao.canal).toBe("nenhum");
    expect(c.confianca).toBe("provavel");
    expect(c.itens[0]).toMatchObject({
      recebivel_id: "ar_EXEMPLODRV1", deducao_do_drive: "parcela", vencimento_estimado: true, atraso_dias: 5,
    });
    expect(c.itens[0]!.evidencias[0]).toContain("Drive, 1.Júlia");
    // os outros itens continuam sem a marca do Drive
    for (const x of a.quem_cobrar.flatMap((k) => k.itens)) if (x.recebivel_id !== "ar_EXEMPLODRV1") expect(x.deducao_do_drive).toBeNull();
  });

  it("Saúde: Drive atrasado pede para arquivar os comprovantes na 1.Júlia", () => {
    const a = analisar(deRetrato(comDrive));
    const f = a.o_que_melhorar.alertas.find((x) => x.id === "fonte_parada:drive_financeiro")!;
    expect(f.frase).toBe("Arquive no Drive (1.Júlia) os comprovantes desde 01/10, para o painel enxergar as parcelas pagas.");
    expect(umaFrase(f.frase)).toBe(true);
  });
});

describe("Drive 1.4.0 — restante de pagamento parcial (drive_pagamento_parcial)", () => {
  const PARCIAL: Retrato["a_receber"][number] = {
    id: "ar_EXEMPLODRV2",
    cliente_id: "cl_EXEMPLOCCCC",
    caso_id: null,
    origem: "drive_pagamento_parcial",
    tipo_de_informacao: "deducao",
    rotulo: "Restante de R$ 8.036,61 — êxito (Drive)",
    valor_cents: 803_661,
    ja_recebido_cents: 700_000,
    vencimento: null,
    referencia_em: "2026-10-12",
    confianca: "provavel",
    evidencias: [
      "Drive, 1.Júlia › 09/2026 › Entradas: 2 comprovantes, o último em 12/09.",
      "Pago R$ 7.000,00 de R$ 8.036,61: falta R$ 1.036,61.",
      "Nenhum pagamento com este nome (ou parecido) depois disso, na planilha nem no extrato.",
      "O prazo do restante não está escrito.",
    ],
  };
  const comParcial: Retrato = { ...RETRATO, versao_do_contrato: "1.4.0", a_receber: [...RETRATO.a_receber, PARCIAL] };

  it("total 803661, já recebido 700000 → em aberto 103661, vencimento estimado = referência", () => {
    const r = deRetrato(comParcial).recebiveis.find((x) => x.id === "ar_EXEMPLODRV2")!;
    expect(r).toMatchObject({
      origem: "honorario", confianca: "provavel", deducao_do_drive: "parcial",
      valor_centavos: 803_661, pago_centavos: 700_000, vencimento: "2026-10-12", vencimento_estimado: true,
    });
    const item = analisar(deRetrato(comParcial)).quem_cobrar.find((c) => c.cliente_id === "cl_EXEMPLOCCCC")!.itens[0]!;
    expect(item).toMatchObject({
      deducao_do_drive: "parcial", em_aberto_centavos: 103_661, valor_total_centavos: 803_661, pago_centavos: 700_000,
    });
  });

  it("dedução marcada como certa é rebaixada para provável", () => {
    const r = deRetrato({ ...comParcial, a_receber: [{ ...PARCIAL, confianca: "certo" }] }).recebiveis[0]!;
    expect(r.confianca).toBe("provavel");
  });
});

describe("Drive — encaixe genérico para a próxima origem de dedução", () => {
  const item: Retrato["a_receber"][number] = {
    ...RETRATO.a_receber[0]!,
    id: "ar_EXEMPLODRV3",
    cliente_id: "cl_EXEMPLOCCCC",
    origem: "drive_outra_deducao",
    tipo_de_informacao: "deducao",
    rotulo: "Algo deduzido do Drive",
    valor_cents: 150_000,
    vencimento: null,
    referencia_em: "2026-10-12",
    confianca: "certo", // dedução marcada como certa é rebaixada
    evidencias: ["Drive, 1.Júlia › 10/2026 › Entradas."],
  };

  it("qualquer outra origem drive_* vira honorário deduzido do Drive ('outra'), provável, com vencimento estimado", () => {
    const r = deRetrato({ ...RETRATO, a_receber: [item] }).recebiveis.find((x) => x.id === "ar_EXEMPLODRV3")!;
    expect(r).toMatchObject({
      origem: "honorario", confianca: "provavel", deducao_do_drive: "outra", vencimento: "2026-10-12", vencimento_estimado: true,
    });
  });

  it("origem desconhecida fora do Drive cai em 'outro', sem marca do Drive", () => {
    const r = deRetrato({ ...RETRATO, a_receber: [{ ...item, origem: "algo_novo" as never }] }).recebiveis[0]!;
    expect(r).toMatchObject({ origem: "outro", deducao_do_drive: null, vencimento: "2026-10-17" });
  });
});
