import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import exemploGrupo from "@/exemplo/retrato.exemplo-2.3-grupo.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { calcularAgora, filtrarExtrato, lerFiltros, porSocio, SEM_SOCIO, sociosDa, entradasDoPeriodo } from "@/lib/visao/contas";
import { ABAS_SO_DO_COMPLETO, FAIXA_DO_GRUPO, selosDoGrupo, soOGrupo } from "@/lib/visao/modo";

/**
 * Pedido da gestão (18/10): o painel pode usar SÓ o grupo do Financeiro como fonte. O coletor v12, com
 * FONTE_DO_PAINEL=grupo, manda o contrato 2.3.0 (ENVIO-DO-RETRATO.md, seção 2.3.0). Tudo aqui é FALSO
 * (exemplo/retrato.exemplo-2.3-grupo.json, que passa no retrato.schema-2.3.json do coletor).
 */

type Bruto = Record<string, unknown> & { extrato: Record<string, unknown>[]; parametros: Record<string, unknown> };
const grupo = () => structuredClone(exemploGrupo) as unknown as Bruto;
const completo = () => structuredClone(exemplo2) as unknown as Bruto;

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

describe("2.3.0: o painel aceita o modo 'só o grupo'", () => {
  it("o retrato do grupo passa (fonte grupo_financeiro no enum)", () => {
    const r = validarRetrato(grupo());
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.maior).toBe(2);
  });

  it("a visão sabe o modo e traz só as linhas do grupo", () => {
    const v = visao(grupo());
    expect(v.modo).toBe("grupo");
    expect(soOGrupo(v)).toBe(true);
    expect(v.extrato.length).toBe(7);
    expect(v.extrato.every((l) => l.fonte === "grupo_financeiro")).toBe(true);
    expect(v.saldos).toBeNull();
    expect(v.a_receber).toEqual([]);
  });

  it("cada linha do grupo traz o selo de como foi lida e a confiança", () => {
    const v = visao(grupo());
    const l = v.extrato.find((x) => x.id === "gr_FALSO00000000001")!;
    expect(l.grupo).toMatchObject({ lido_por: "texto_e_ia", confianca: "alta", tambem_no_banco: true });
    expect(v.extrato.every((x) => x.grupo !== null)).toBe(true);
  });

  it("os números do grupo: leitura da IA, livro e o que ficou fora das somas", () => {
    const v = visao(grupo());
    expect(v.conferencia.grupo).toMatchObject({ leitura_ia: "parada", pendentes: 88, arquivos_sem_valor: 25 });
    expect(v.grupo_financeiro?.livro).toMatchObject({ ligado: true, desde: "2026-09-24" });
    expect(v.grupo_financeiro?.fora_do_extrato.map((f) => f.motivo)).toEqual(["direcao_desconhecida", "sem_valor"]);
    expect(v.grupo_financeiro?.fontes_fora_do_modo).toContain("mercado_pago");
  });

  it("recusa linha do grupo sem o bloco `grupo`, selo desconhecido ou fonte desconhecida", () => {
    const semGrupo = grupo();
    delete semGrupo.extrato[0]!.grupo;
    expect(validarRetrato(semGrupo).ok).toBe(false);

    const seloRuim = grupo();
    (seloRuim.extrato[0]!.grupo as Record<string, unknown>).lido_por = "adivinhou";
    expect(validarRetrato(seloRuim).ok).toBe(false);

    const confiancaRuim = grupo();
    (confiancaRuim.extrato[0]!.grupo as Record<string, unknown>).confianca = "total";
    expect(validarRetrato(confiancaRuim).ok).toBe(false);

    const fonteRuim = grupo();
    fonteRuim.extrato[0]!.fonte = "grupo_do_vizinho";
    expect(validarRetrato(fonteRuim).ok).toBe(false);

    const modoRuim = grupo();
    modoRuim.parametros.fonte_do_painel = "metade";
    expect(validarRetrato(modoRuim).ok).toBe(false);
  });

  it("no modo grupo, uma linha de outra fonte que escapar não aparece (as telas mostram SÓ o grupo)", () => {
    const r = grupo();
    const doBanco = completo().extrato.find((t) => t.fonte === "mercado_pago")!;
    r.extrato.push(doBanco);
    expect(validarRetrato(r).ok).toBe(true);
    const v = visao(r);
    expect(v.extrato.some((l) => l.id === doBanco.id)).toBe(false);
    expect(v.extrato.length).toBe(7);
  });

  it("linha do grupo sem `conferencia.situacao` fica não conferida (não vira 'conferida pela planilha')", () => {
    const r = grupo();
    delete (r.extrato[1]!.conferencia as Record<string, unknown>).situacao;
    const l = visao(r).extrato.find((x) => x.id === "gr_FALSO00000000002")!;
    expect(l.conferencia.situacao).toBe("nao_conferido");
  });
});

describe("2.0, 2.1, 2.2 e 2.3 completo continuam como antes", () => {
  it("o 2.0 de exemplo é o modo completo, sem bloco do grupo", () => {
    const v = visao(completo());
    expect(v.modo).toBe("completo");
    expect(soOGrupo(v)).toBe(false);
    expect(v.grupo_financeiro).toBeNull();
    expect(v.extrato.every((l) => l.grupo === null)).toBe(true);
  });

  it.each(["2.1.0", "2.2.0", "2.3.0"])("o mesmo retrato completo como %s passa e é completo", (versao) => {
    const r = completo();
    r.versao_do_contrato = versao;
    if (versao === "2.3.0") r.parametros.fonte_do_painel = "completo";
    const v = visao(r);
    expect(v.versao).toBe(versao);
    expect(v.modo).toBe("completo");
  });

  it("2.3.0 sem fonte_do_painel = completo (ausente = completo)", () => {
    const r = completo();
    r.versao_do_contrato = "2.3.0";
    expect(visao(r).modo).toBe("completo");
  });

  it("o bloco grupo_financeiro torto some (vira null) em vez de recusar o retrato inteiro", () => {
    const r = grupo();
    r.grupo_financeiro = { modo: "so_o_grupo", livro: "quebrado" };
    const v = visao(r);
    expect(v.modo).toBe("grupo");
    expect(v.grupo_financeiro).toBeNull();
  });
});

describe("as telas do modo grupo", () => {
  const v = visao(grupo());

  it("a faixa do topo diz a fonte e que a troca é na VPS (sem link para o modo completo)", () => {
    expect(FAIXA_DO_GRUPO.titulo).toBe("Fonte: só o grupo do Financeiro");
    expect(FAIXA_DO_GRUPO.texto).toMatch(/VPS/);
    expect(FAIXA_DO_GRUPO.texto).not.toMatch(/https?:/);
  });

  it("A receber e Diferenças (banco × planilha) saem do menu: só existem no modo completo", () => {
    expect([...ABAS_SO_DO_COMPLETO].sort()).toEqual(["/a-receber", "/diferencas"]);
  });

  it("os selos: como foi lido, confiança, divergência, comprovante, banco e nome a conferir", () => {
    const selos = (id: string) => selosDoGrupo(v.extrato.find((l) => l.id === id)!.grupo!).map((s) => s.texto);
    expect(selos("gr_FALSO00000000001")).toEqual(["Texto e IA concordam", "Confiança alta", "Já apareceu no banco"]);
    expect(selos("gr_FALSO00000000002")).toEqual(["Tirado do texto", "Confiança média", "Nome a conferir"]);
    expect(selos("gr_FALSO00000000003")).toEqual(["Lido pela IA", "Confiança média"]);
    expect(selos("gr_FALSO00000000004")).toEqual(["Tirado do texto", "Confiança baixa", "Valores divergem", "Valor sem R$"]);
    expect(selos("gp_FALSO00000000005")).toEqual(["Tirado do texto", "Confiança baixa", "Sem comprovante"]);
  });

  it("a soma do mês é só do grupo: o descartado e o que ficou fora do extrato não contam", () => {
    const a = calcularAgora(v);
    // Outubro: 873,40 + 50,00 + 3.000,00 (o 200,00 descartado fica fora); saídas 1.712,60 + 764,20.
    expect(a.mes.entradas).toBe(87340 + 5000 + 300000);
    expect(a.mes.saidas).toBe(171260 + 76420);
    expect(a.hoje.entradas).toBe(300000);
    expect(a.a_receber_do_mes).toEqual({ registrado: 0, deducao: 0, itens: 0, vencido_antes: 0 });
  });

  it("filtros do Extrato por confiança e por como foi lido", () => {
    const f = lerFiltros(v, { confianca: "baixa" });
    expect(f.confianca).toBe("baixa");
    expect(filtrarExtrato(v, f).map((l) => l.id)).toEqual(["gr_FALSO00000000004", "gp_FALSO00000000005"]);
    expect(filtrarExtrato(v, lerFiltros(v, { lido_por: "ia" })).map((l) => l.id)).toEqual(["gr_FALSO00000000003"]);
    expect(lerFiltros(v, { confianca: "xyz", lido_por: "xyz" })).toMatchObject({ confianca: "", lido_por: "" });
    expect(filtrarExtrato(v, lerFiltros(v, { fonte: "grupo_financeiro" })).length).toBe(6);
  });

  it("por sócio: a captação escrita no grupo conta; o resto cai em 'Sem sócio identificado'", () => {
    const p = porSocio(entradasDoPeriodo(v, { de: "2026-10-01", ate: v.hoje }), sociosDa(v));
    const tiago = p.linhas.find((l) => l.nome === "Tiago")!;
    expect(tiago.por_quem_fechou.cents).toBe(87340);
    expect(p.linhas.find((l) => l.nome === SEM_SOCIO)!.por_quem_fechou.cents).toBe(5000 + 300000);
    expect(p.quem_fechou_de).toMatchObject({ captacao_do_grupo: 1 });
  });
});
