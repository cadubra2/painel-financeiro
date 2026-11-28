import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { entradasDoPeriodo } from "@/lib/visao/contas";
import { AREA_NAO_IDENTIFICADA, areaDaEntrada, ligadaPor, porArea, porAreaMesAMes, seloDaLigacao } from "@/lib/visao/por-area";
import { COMO_LIGOU } from "@/lib/visao/rotulos";
import type { Atribuicao, LinhaDoExtrato } from "@/lib/visao/tipos";

type Bruto = Record<string, unknown> & { extrato: Record<string, unknown>[] };

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

/** O exemplo FALSO 2.0 virado 2.1.0: cada entrada ganha `atribuicao` a partir do caso, como o coletor v10 faz. */
function exemplo21(): Bruto {
  const r = structuredClone(exemplo2) as unknown as Bruto;
  r.versao_do_contrato = "2.1.0";
  for (const t of r.extrato) {
    if (t.direcao !== "entrada") continue;
    const caso = t.caso as { advogado: string | null; captacao: string | null } | null;
    t.atribuicao = {
      advogado: caso?.advogado ?? null,
      quem_fechou: caso?.captacao ?? null,
      quem_fechou_de: caso?.captacao ? "captacao_da_planilha" : null,
    };
  }
  return r;
}

/** Uma entrada mínima: só o que a régua da área lê. */
function entrada(a: Partial<Atribuicao> | null, area: string | null = null, valor_cents = 10_000): LinhaDoExtrato {
  return {
    valor_cents,
    caso: area === null ? null : { id: "cs_FALSO", area, advogado: null, captacao: null, origem: null, status: null },
    atribuicao: a === null ? null : { advogado: null, quem_fechou: null, quem_fechou_de: null, socio_moskit: null, ...a },
  } as LinhaDoExtrato;
}

describe("a régua da área de cada entrada (18/10)", () => {
  it("1º o advogado responsável do caso: Diego = Imobiliário, Marcos = Administrativo, Tiago = Educacional", () => {
    expect(areaDaEntrada(entrada({ advogado: "Diego" }))).toEqual({ area: "Imobiliário", socio: "Diego", regua: "advogado" });
    expect(areaDaEntrada(entrada({ advogado: "Marcos" }))).toEqual({ area: "Administrativo", socio: "Marcos", regua: "advogado" });
    expect(areaDaEntrada(entrada({ advogado: "Tiago" }))).toEqual({ area: "Educacional", socio: "Tiago", regua: "advogado" });
  });

  it("2º quem fechou, quando o advogado não é sócio (ou não veio)", () => {
    expect(areaDaEntrada(entrada({ advogado: "Beatriz", quem_fechou: "Marcos" }))).toEqual({ area: "Administrativo", socio: "Marcos", regua: "quem_fechou" });
    expect(areaDaEntrada(entrada({ quem_fechou: "Diego" }))).toEqual({ area: "Imobiliário", socio: "Diego", regua: "quem_fechou" });
  });

  it("o advogado vem antes de quem fechou", () => {
    expect(areaDaEntrada(entrada({ advogado: "Tiago", quem_fechou: "Diego" }))).toEqual({ area: "Educacional", socio: "Tiago", regua: "advogado" });
  });

  it("3º o Moskit (contrato 2.2.0), só depois dos dois", () => {
    expect(areaDaEntrada(entrada({ socio_moskit: "Tiago" }))).toEqual({ area: "Educacional", socio: "Tiago", regua: "moskit" });
    expect(areaDaEntrada(entrada({ quem_fechou: "Marcos", socio_moskit: "Tiago" }))).toEqual({ area: "Administrativo", socio: "Marcos", regua: "quem_fechou" });
  });

  it("Base de Clientes e nomes que não são sócio não contam como sócio", () => {
    expect(areaDaEntrada(entrada({ advogado: "Beatriz", quem_fechou: "Base de Clientes" }))).toEqual({ area: AREA_NAO_IDENTIFICADA, socio: null, regua: "nenhuma" });
    expect(areaDaEntrada(entrada({ advogado: "constructor", quem_fechou: "toString" }))).toEqual({ area: AREA_NAO_IDENTIFICADA, socio: null, regua: "nenhuma" });
  });

  it("caso de outra área (Família, Médico…) vai pela área do caso, mesmo com sócio", () => {
    expect(areaDaEntrada(entrada({ advogado: "Tiago" }, "Família"))).toEqual({ area: "Família", socio: "Tiago", regua: "area_do_caso" });
    expect(areaDaEntrada(entrada({}, "Médico"))).toEqual({ area: "Médico", socio: null, regua: "area_do_caso" });
  });

  it("sem sócio, a área do caso; a grafia sem acento cai na mesma área", () => {
    expect(areaDaEntrada(entrada({ advogado: "Beatriz" }, " imobiliario "))).toEqual({ area: "Imobiliário", socio: null, regua: "area_do_caso" });
    expect(areaDaEntrada(entrada(null, "Consumidor"))).toEqual({ area: "Consumidor", socio: null, regua: "area_do_caso" });
  });

  it("com sócio e caso de uma das três áreas, vale o sócio", () => {
    expect(areaDaEntrada(entrada({ advogado: "Diego" }, "Administrativo"))).toEqual({ area: "Imobiliário", socio: "Diego", regua: "advogado" });
  });

  it("sem sócio e sem área: Área não identificada", () => {
    expect(areaDaEntrada(entrada(null))).toEqual({ area: AREA_NAO_IDENTIFICADA, socio: null, regua: "nenhuma" });
    expect(areaDaEntrada(entrada({}, "  "))).toEqual({ area: AREA_NAO_IDENTIFICADA, socio: null, regua: "nenhuma" });
  });
});

describe("porArea: soma, ordem e quanto ficou atribuído", () => {
  const linhas = [
    entrada({ advogado: "Diego" }, null, 30_000),
    entrada({ quem_fechou: "Diego" }, null, 10_000),
    entrada({ advogado: "Tiago" }, "Família", 20_000),
    entrada({}, "Médico", 30_000),
    entrada({}, "Família", 5_000),
    entrada(null, null, 5_000),
  ];
  const p = porArea(linhas);

  it("as três áreas dos sócios primeiro (mesmo zeradas), as outras pelo valor e a não identificada por último", () => {
    expect(p.linhas.map((l) => l.area)).toEqual(["Imobiliário", "Administrativo", "Educacional", "Médico", "Família", AREA_NAO_IDENTIFICADA]);
    expect(p.linhas.map((l) => l.socio)).toEqual(["Diego", "Marcos", "Tiago", null, null, null]);
  });

  it("cada linha soma o seu dinheiro e conta a régua usada", () => {
    const imob = p.linhas[0]!;
    expect(imob.conta).toEqual({ cents: 40_000, pagamentos: 2 });
    expect(imob.reguas).toEqual({ advogado: 1, quem_fechou: 1 });
    const familia = p.linhas.find((l) => l.area === "Família")!;
    expect(familia.conta).toEqual({ cents: 25_000, pagamentos: 2 });
    expect(familia.reguas).toEqual({ area_do_caso: 2 });
    expect(p.linhas[1]!.conta).toEqual({ cents: 0, pagamentos: 0 });
  });

  it("as linhas somam o total", () => {
    expect(p.total).toEqual({ cents: 100_000, pagamentos: 6 });
    expect(p.linhas.reduce((t, l) => t + l.conta.cents, 0)).toBe(p.total.cents);
  });

  it("atribuído = a parte do valor com sócio identificado (Diego 40 + Tiago 20 de 100)", () => {
    expect(p.atribuido).toBeCloseTo(0.6);
  });

  it("sem entradas: tudo zero, sem dividir por zero", () => {
    const vazio = porArea([]);
    expect(vazio.atribuido).toBe(0);
    expect(vazio.total).toEqual({ cents: 0, pagamentos: 0 });
    expect(vazio.linhas.map((l) => l.area)).toEqual(["Imobiliário", "Administrativo", "Educacional", AREA_NAO_IDENTIFICADA]);
  });
});

describe("com o exemplo FALSO (2.1.0)", () => {
  const v = visao(exemplo21());
  const mes = { de: `${v.hoje.slice(0, 7)}-01`, ate: v.hoje };
  const doMes = entradasDoPeriodo(v, mes);
  const p = porArea(doMes);

  it("o mês atual: soma o mesmo que Entradas", () => {
    expect(p.total.cents).toBe(doMes.reduce((t, l) => t + l.valor_cents, 0));
    expect(p.total.pagamentos).toBe(doMes.length);
  });

  it("Diego (advogado) vai para Imobiliário; o caso de Família do Tiago e o Previdenciário vão pela área do caso", () => {
    const soma = (f: (l: LinhaDoExtrato) => boolean) => doMes.filter(f).reduce((t, l) => t + l.valor_cents, 0);
    const da = (area: string) => p.linhas.find((l) => l.area === area);
    expect(da("Imobiliário")!.conta.cents).toBe(soma((l) => l.caso?.advogado === "Diego"));
    expect(da("Imobiliário")!.reguas).toEqual({ advogado: 2 });
    expect(da("Família")!.conta.cents).toBe(soma((l) => l.caso?.area === "Família"));
    expect(da("Previdenciário")!.conta.cents).toBe(soma((l) => l.caso?.area === "Previdenciário"));
    expect(da(AREA_NAO_IDENTIFICADA)!.conta.cents).toBe(soma((l) => l.caso === null));
    expect(da("Administrativo")!.conta.cents).toBe(0);
  });

  it("atribuído = Diego, Tiago (Família) e Marcos (quem fechou o Previdenciário)", () => {
    const comSocio = doMes.filter((l) => l.caso !== null).reduce((t, l) => t + l.valor_cents, 0);
    expect(p.atribuido).toBeCloseTo(comSocio / p.total.cents);
    expect(p.atribuido).toBeGreaterThan(0);
    expect(p.atribuido).toBeLessThan(1);
  });

  it("mês a mês: o mês atual primeiro, e cada mês soma as entradas dele", () => {
    const meses = porAreaMesAMes(v);
    expect(meses[0]!.mes).toBe(v.hoje.slice(0, 7));
    expect(meses[0]!.p.total).toEqual(p.total);
    for (const { mes: m, p: pm } of meses.slice(1)) {
      const doM = v.extrato.filter((l) => l.na_soma && l.direcao === "entrada" && l.data_no_caixa.startsWith(m));
      expect(pm.total.cents).toBe(doM.reduce((t, l) => t + l.valor_cents, 0));
    }
  });

  it("2.2.0: o sócio do Moskit chega à tela e entra como 3ª régua", () => {
    const r = exemplo21();
    r.versao_do_contrato = "2.2.0";
    const sem = r.extrato.find((t) => t.direcao === "entrada" && t.caso === null && (t.soma as { na_soma: boolean }).na_soma)!;
    (sem.atribuicao as Record<string, unknown>).socio_moskit = "Marcos";
    const v22 = visao(r);
    const linha = v22.extrato.find((l) => l.id === sem.id)!;
    expect(linha.atribuicao?.socio_moskit).toBe("Marcos");
    expect(areaDaEntrada(linha)).toEqual({ area: "Administrativo", socio: "Marcos", regua: "moskit" });
  });

  it("socio_moskit torto não derruba a atribuição", () => {
    const r = exemplo21();
    const e = r.extrato.find((t) => t.direcao === "entrada" && t.caso !== null)!;
    (e.atribuicao as Record<string, unknown>).socio_moskit = 42;
    const linha = visao(r).extrato.find((l) => l.id === e.id)!;
    expect(linha.atribuicao?.advogado).not.toBeNull();
    expect(linha.atribuicao?.socio_moskit).toBeNull();
  });
});

describe("2.6.0: a entrada que o coletor v18 LIGOU para achar a área (Área das entradas, 18/11)", () => {
  const ligada = (por: string | null, a: Partial<Atribuicao>, valor_cents: number): LinhaDoExtrato => entrada({ ...a, ligada_por: por } as Partial<Atribuicao>, null, valor_cents);

  it("conta à parte, em cada área, o que veio pelo nome parecido e pelo mesmo CPF/CNPJ de antes", () => {
    const p = porArea([
      ligada("nome_parecido", { advogado: "Diego" }, 30_000),
      ligada("mesmo_documento_antes", { advogado: "Diego" }, 10_000),
      ligada(null, { advogado: "Diego" }, 5_000),
      ligada(null, { advogado: "Tiago" }, 7_000),
    ]);
    const imob = p.linhas.find((l) => l.area === "Imobiliário")!;
    expect(imob.conta).toEqual({ cents: 45_000, pagamentos: 3 });
    expect(imob.ligadas).toEqual({ cents: 40_000, pagamentos: 2, por: { nome_parecido: 1, mesmo_documento_antes: 1 } });
    expect(p.linhas.find((l) => l.area === "Educacional")!.ligadas).toEqual({ cents: 0, pagamentos: 0, por: {} });
    expect(p.ligadas).toEqual({ cents: 40_000, pagamentos: 2 });
  });

  it("ligadaPor: só os dois valores conhecidos; o resto (ou nada) é null", () => {
    expect(ligadaPor(ligada("nome_parecido", {}, 1))).toBe("nome_parecido");
    expect(ligadaPor(ligada("mesmo_documento_antes", {}, 1))).toBe("mesmo_documento_antes");
    expect(ligadaPor(ligada("outra_coisa", {}, 1))).toBeNull();
    expect(ligadaPor(entrada(null))).toBeNull();
  });

  it("o selo: o nome pede conferência; o mesmo CPF/CNPJ só diz de onde veio", () => {
    expect(seloDaLigacao({ nome_parecido: 2 })).toBe("2 ligadas pelo nome — conferir");
    expect(seloDaLigacao({ mesmo_documento_antes: 1 })).toBe("1 ligada pelo mesmo CPF/CNPJ de um pagamento anterior");
    expect(seloDaLigacao({ nome_parecido: 1, mesmo_documento_antes: 3 })).toBe("1 ligada pelo nome — conferir · 3 pelo mesmo CPF/CNPJ de um pagamento anterior");
    expect(seloDaLigacao({})).toBeNull();
  });

  it("o rótulo da linha ligada pelo nome parecido diz 'conferir'", () => {
    expect(COMO_LIGOU.nome_parecido).toMatch(/conferir/);
  });

  it("o retrato 2.6.0 traz ligada_por até a visão; torto, some sem recusar o retrato", () => {
    const r = exemplo21();
    r.versao_do_contrato = "2.6.0";
    const [e1, e2] = r.extrato.filter((t) => t.direcao === "entrada" && t.atribuicao);
    (e1!.atribuicao as Record<string, unknown>).ligada_por = "nome_parecido";
    (e2!.atribuicao as Record<string, unknown>).ligada_por = 42;
    const v26 = visao(r);
    expect(v26.extrato.find((l) => l.id === e1!.id)!.atribuicao?.ligada_por).toBe("nome_parecido");
    const l2 = v26.extrato.find((l) => l.id === e2!.id)!;
    expect(l2.atribuicao?.ligada_por).toBeNull();
    expect(l2.atribuicao?.advogado).toBe((e2!.atribuicao as { advogado: string | null }).advogado);
  });
});
