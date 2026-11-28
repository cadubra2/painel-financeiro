import { describe, expect, it } from "vitest";
import exemplo1 from "@/exemplo/retrato.exemplo.json";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import schema2 from "@/exemplo/retrato.schema-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import {
  calcularAgora,
  categoriasQueSubiram,
  filtrarExtrato,
  fimDoMes,
  lerFiltros,
  mesAMes,
  mesmoDiaEm,
  totais,
} from "@/lib/visao/contas";

type Bruto = Record<string, unknown> & { extrato: Record<string, unknown>[] };
const copia2 = () => structuredClone(exemplo2) as unknown as Bruto;

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

describe("contrato 2.0 — validação", () => {
  it("o schema copiado é o 2.0.0 e o exemplo FALSO traz todas as chaves obrigatórias", () => {
    expect(schema2.properties.versao_do_contrato.enum).toEqual(["2.0.0"]);
    for (const k of schema2.required) expect(exemplo2).toHaveProperty(k);
  });

  it("o exemplo 2.0 passa e é lido como versão maior 2", () => {
    const v = validarRetrato(exemplo2);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.maior).toBe(2);
  });

  it("o 1.x de hoje (1.5/1.6) continua aceito, como versão maior 1", () => {
    const v = validarRetrato(exemplo1);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.maior).toBe(1);
    const sem16 = { ...structuredClone(exemplo1), versao_do_contrato: "1.5.0" };
    expect(validarRetrato(sem16).ok).toBe(true);
  });

  it("2.1, 2.2…: campos novos são tolerados", () => {
    const r = copia2();
    r.versao_do_contrato = "2.1.0";
    r.campo_novo = { qualquer: 1 };
    r.extrato[0]!.outro_campo = "x";
    expect(validarRetrato(r).ok).toBe(true);
  });

  it("recusa na_soma que não combina com motivo_fora", () => {
    const r = copia2();
    r.extrato[0]!.soma = { na_soma: true, motivo_fora: "prevista" };
    expect(validarRetrato(r).ok).toBe(false);
    r.extrato[0]!.soma = { na_soma: false, motivo_fora: null };
    expect(validarRetrato(r).ok).toBe(false);
  });

  it("recusa fonte desconhecida, valor negativo e motivo fora do enum", () => {
    for (const mudar of [
      (l: Record<string, unknown>) => (l.fonte = "banco_inventado"),
      (l: Record<string, unknown>) => (l.valor_cents = -100),
      (l: Record<string, unknown>) => (l.soma = { na_soma: false, motivo_fora: "porque_sim" }),
    ]) {
      const r = copia2();
      mudar(r.extrato[0]!);
      expect(validarRetrato(r).ok).toBe(false);
    }
  });

  it("recusa pacote em partes (ainda não montado pelo painel) em vez de publicar pela metade", () => {
    const r = copia2();
    r.pacote = { ...(r.pacote as object), parte: 1, de: 3 };
    const v = validarRetrato(r);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).toContain("partes");
  });

  it("o motivo da recusa não ecoa nome de cliente", () => {
    const r = copia2();
    r.extrato[0]!.pessoa = { papel: "cliente", nome: "Fulana Exemplo", cliente_id: 7, como_ligou: null };
    const v = validarRetrato(r);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.motivo).not.toContain("Fulana");
  });
});

describe("Visão do 2.0", () => {
  const v = visao(exemplo2);
  const bruto = exemplo2.extrato;

  it("traz toda linha do extrato, sem esconder a não conferida nem a fora da soma", () => {
    expect(v.extrato).toHaveLength(bruto.length);
    expect(new Set(v.extrato.map((l) => l.id)).size).toBe(bruto.length);
    expect(v.extrato.some((l) => l.conferencia.situacao === "nao_conferido")).toBe(true);
    expect(v.extrato.some((l) => !l.na_soma)).toBe(true);
  });

  it("a soma é a do contrato: na_soma, entradas − saídas, por data_no_caixa", () => {
    const esperado = { entradas: 0, saidas: 0 };
    for (const l of bruto) {
      if (!l.soma.na_soma) continue;
      if (l.direcao === "entrada") esperado.entradas += l.valor_cents;
      else esperado.saidas += l.valor_cents;
    }
    const t = totais(v.extrato);
    expect(t.entradas).toBe(esperado.entradas);
    expect(t.saidas).toBe(esperado.saidas);
    expect(t.resultado).toBe(esperado.entradas - esperado.saidas);
  });

  it("o espelho da planilha fica fora e o par aponta para a linha do banco", () => {
    const espelho = v.extrato.find((l) => l.motivo_fora === "espelho_do_banco");
    expect(espelho).toBeTruthy();
    expect(espelho!.na_soma).toBe(false);
    for (const id of espelho!.conferencia.par_ids) expect(v.extrato.find((l) => l.id === id)?.na_soma).toBe(true);
  });

  it("a possível dobra é marcada, mas continua na soma", () => {
    const dobras = v.extrato.filter((l) => l.possivel_dobra_com.length > 0);
    expect(dobras.length).toBeGreaterThan(0);
    for (const d of dobras) expect(d.na_soma).toBe(true);
  });

  it("traz saldo, contratos, consultas e parcelas do Drive", () => {
    expect(v.saldos?.contas.length).toBeGreaterThan(0);
    expect(v.contratos?.itens.length).toBeGreaterThan(0);
    expect(v.consultas?.length).toBeGreaterThan(0);
    expect(v.parcelas_do_drive?.length).toBeGreaterThan(0);
    expect(v.coletor?.intervalo_minutos).toBe(2);
  });

  it("extrato do mais novo para o mais velho", () => {
    const datas = v.extrato.map((l) => l.data);
    expect(datas).toEqual([...datas].sort().reverse());
  });

  it("Agora: o mês soma as linhas do mês até hoje; hoje é o dia do retrato no fuso do escritório", () => {
    const a = calcularAgora(v);
    expect(v.hoje).toBe("2026-10-16");
    const doMes = v.extrato.filter((l) => l.data_no_caixa >= "2026-10-01" && l.data_no_caixa <= v.hoje);
    expect(a.mes.entradas).toBe(totais(doMes).entradas);
    expect(a.mes.saidas).toBe(totais(doMes).saidas);
    expect(a.mes_passado.rotulo).toBe("set/2026");
    expect(a.ano_passado?.rotulo).toBe("out/2025");
    expect(a.nao_conferidas_do_mes.linhas).toBe(doMes.filter((l) => l.na_soma && l.conferencia.situacao === "nao_conferido").length);
  });

  it("mês a mês cobre a janela de 13 meses, do mais novo ao mais velho", () => {
    const m = mesAMes(v);
    expect(m[0]?.mes).toBe("2026-10");
    expect(m.at(-1)?.mes).toBe("2025-10");
    expect(m).toHaveLength(13);
  });

  it("o que subiu não quebra e só lista aumento", () => {
    for (const c of categoriasQueSubiram(v)) expect(c.no_mes).toBeGreaterThan(c.media_anteriores);
  });
});

describe("Visão do 1.x (o que a VPS manda hoje)", () => {
  const v = visao(exemplo1);
  const inicio = exemplo1.parametros.inicio_do_financeiro;

  it("junta banco e planilha numa lista só (vencimento sem recebimento fica só em A receber)", () => {
    const recebidas = exemplo1.planilha.entradas.filter((e) => e.recebimento).length;
    expect(recebidas).toBeLessThan(exemplo1.planilha.entradas.length);
    const n = exemplo1.movimentos.length + recebidas + exemplo1.planilha.saidas.length + exemplo1.planilha.obra.length;
    expect(v.extrato).toHaveLength(n);
    expect(v.maior).toBe(1);
    expect(v.saldos).toBeNull();
    expect(v.contratos).toBeNull();
  });

  it("regra do 1.x: banco pelo no_caixa; planilha só antes do início do financeiro", () => {
    for (const m of exemplo1.movimentos) expect(v.extrato.find((l) => l.id === m.id)?.na_soma).toBe(m.no_caixa);
    for (const l of v.extrato.filter((x) => x.fonte.startsWith("planilha_"))) {
      if (l.data_no_caixa > v.hoje) expect(l.motivo_fora).toBe("prevista");
      else if (l.data_no_caixa >= inicio) expect(l.motivo_fora).toBe("regra_de_data_1x");
      else expect(l.na_soma).toBe(true);
    }
  });

  it("o nome do cliente aparece na linha da planilha", () => {
    const e = exemplo1.planilha.entradas.find((x) => x.cliente && x.recebimento);
    expect(v.extrato.find((l) => l.id === e?.id)?.pessoa?.nome).toBe(e?.cliente);
  });

  it("a receber traz o nome do cliente pelo dicionário", () => {
    for (const a of v.a_receber) expect(a.cliente.nome).toBeTruthy();
  });
});

describe("filtros do Extrato", () => {
  const v = visao(exemplo2);

  it("sem nada, é o mês atual até hoje", () => {
    const f = lerFiltros(v, {});
    expect(f.periodo).toBe("mes");
    expect([f.de, f.ate]).toEqual(["2026-10-01", "2026-10-16"]);
  });

  it("datas livres valem quando não há período; período escolhido vence as datas", () => {
    expect(lerFiltros(v, { de: "2026-09-01", ate: "2026-09-30" })).toMatchObject({ periodo: "livre", de: "2026-09-01", ate: "2026-09-30" });
    expect(lerFiltros(v, { periodo: "hoje", de: "2026-09-01", ate: "2026-09-30" })).toMatchObject({ periodo: "hoje", de: v.hoje, ate: v.hoje });
  });

  it("valores inválidos viram 'sem filtro', nunca erro", () => {
    const f = lerFiltros(v, { fonte: "<script>", direcao: "x", conferencia: "y", soma: "z", mostrar: "-5", periodo: "nada" });
    expect(f).toMatchObject({ fonte: "", direcao: "", conferencia: "", soma: "", periodo: "mes" });
    expect(f.mostrar).toBeGreaterThan(0);
  });

  it("busca sem acento e em qualquer parte", () => {
    const f = lerFiltros(v, { periodo: "tudo", q: "joao inventado" });
    const achou = filtrarExtrato(v, f);
    expect(achou.length).toBeGreaterThan(0);
    for (const l of achou) expect(l.pessoa?.nome).toContain("João");
  });

  it("conferência, dobra, soma e direção", () => {
    const tudo = (p: Record<string, string>) => filtrarExtrato(v, lerFiltros(v, { periodo: "tudo", ...p }));
    expect(tudo({ conferencia: "nao_conferido" }).every((l) => l.conferencia.situacao === "nao_conferido")).toBe(true);
    expect(tudo({ dobra: "1" }).every((l) => l.possivel_dobra_com.length > 0)).toBe(true);
    expect(tudo({ soma: "fora" }).every((l) => !l.na_soma)).toBe(true);
    expect(tudo({ direcao: "saida" }).every((l) => l.direcao === "saida")).toBe(true);
    expect(tudo({}).length).toBe(v.extrato.length);
  });

  it("cliente pelo nome (parte) ou pelo id", () => {
    const tudo = (p: Record<string, string>) => filtrarExtrato(v, lerFiltros(v, { periodo: "tudo", ...p }));
    const porNome = tudo({ cliente: "ana falsa" });
    expect(porNome.length).toBeGreaterThan(0);
    const id = porNome[0]!.pessoa!.cliente_id!;
    expect(tudo({ cliente: id }).length).toBe(porNome.length);
  });
});

describe("datas", () => {
  it("fim do mês e o mesmo dia em mês mais curto", () => {
    expect(fimDoMes("2026-02")).toBe("2026-02-28");
    expect(fimDoMes("2028-02")).toBe("2028-02-29");
    expect(mesmoDiaEm("2026-09", "2026-10-31")).toBe("2026-09-30");
    expect(mesmoDiaEm("2026-09", "2026-10-16")).toBe("2026-09-16");
  });
});

describe("decisões da gestão (16/10)", () => {
  // 18/11/2026: a gestão mudou a saída — a divisão de lucro aparece à parte ("Distribuição aos sócios"), fora do Saiu.
  // A ENTRADA com categoria de dividendos continua fora do painel.
  it("saída de dividendos aparece como distribuição aos sócios (18/11); entrada de dividendos continua fora", () => {
    const r = copia2();
    const n = r.extrato.length;
    const linha = r.extrato.find((l) => l.direcao === "saida")!;
    (linha.categoria as Record<string, unknown>).conta = "Distribuição de Lucros";
    const outra = r.extrato.find((l) => l !== linha && l.direcao === "saida")!;
    (outra.categoria as Record<string, unknown>).plano = "9. Dividendos";
    const entrada = r.extrato.find((l) => l.direcao === "entrada")!;
    (entrada.categoria as Record<string, unknown>).conta = "Dividendos";
    const v = visao(r);
    expect(v.extrato).toHaveLength(n - 1);
    expect(v.extrato.some((l) => l.id === entrada.id)).toBe(false);
    for (const id of [linha.id, outra.id]) expect(v.extrato.find((l) => l.id === id)?.distribuicao).toBe("categoria");
  });

  it("fornecedor da saída aparece e é achado pelo filtro de cliente ou fornecedor", () => {
    const v = visao(exemplo2);
    const comFornecedor = v.extrato.filter((l) => l.direcao === "saida" && l.pessoa?.papel === "fornecedor");
    expect(comFornecedor.length).toBeGreaterThan(0);
    const nome = comFornecedor[0]!.pessoa!.nome!;
    expect(filtrarExtrato(v, lerFiltros(v, { periodo: "tudo", cliente: nome })).map((l) => l.id)).toContain(comFornecedor[0]!.id);
  });
});
