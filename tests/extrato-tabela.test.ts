import { describe, expect, it } from "vitest";
import exemplo2 from "@/exemplo/retrato.exemplo-2.0.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao, type Visao } from "@/lib/visao";
import { filtrarExtrato, lerFiltros, totais } from "@/lib/visao/contas";
import { buscaDoExtrato, filtrarLinhas, linhasDoPeriodo, totaisDaTabela } from "@/lib/visao/extrato-tabela";

/**
 * Extrato com tabela (TanStack Table, 18/11/2026). O servidor manda as linhas do PERÍODO; a busca, os filtros, a
 * ordem e as páginas correm no aparelho. A regra dos filtros é a mesma de antes (filtrarExtrato), e o endereço
 * continua dizendo os filtros, para os links das outras abas e para mandar a alguém. Dados FALSOS.
 */

function visao(bruto: unknown): Visao {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

const v = visao(exemplo2);

describe("o servidor manda só o período; o aparelho filtra o resto", () => {
  it("filtrar no aparelho dá o mesmo que filtrar no servidor (a regra é uma só)", () => {
    const casos: Record<string, string>[] = [
      { periodo: "tudo" },
      { periodo: "tudo", direcao: "entrada" },
      { periodo: "tudo", direcao: "saida", soma: "na_soma", distribuicao: "sem" },
      { periodo: "tudo", conferencia: "nao_conferido" },
      { periodo: "tudo", soma: "fora" },
      { periodo: "tudo", fonte: "mercado_pago", q: "pix" },
      { periodo: "mes-passado", conferencia: "conferido" },
    ];
    for (const p of casos) {
      const f = lerFiltros(v, p);
      const doPeriodo = linhasDoPeriodo(v, f);
      expect(filtrarLinhas(doPeriodo, f).map((l) => l.id), JSON.stringify(p)).toEqual(filtrarExtrato(v, f).map((l) => l.id));
    }
  });

  it("o período corta pelo dia do caixa", () => {
    const f = lerFiltros(v, { periodo: "mes-passado" });
    expect(linhasDoPeriodo(v, f).every((l) => l.data_no_caixa >= f.de && l.data_no_caixa <= f.ate)).toBe(true);
  });

  it("os totais acompanham o filtro e contam fora da soma à parte", () => {
    const f = lerFiltros(v, { periodo: "tudo" });
    const linhas = filtrarLinhas(linhasDoPeriodo(v, f), f);
    const t = totaisDaTabela(linhas);
    expect(t).toMatchObject(totais(linhas));
    const fora = linhas.filter((l) => !l.na_soma);
    expect(t.fora).toEqual({ linhas: fora.length, valor: fora.reduce((s, l) => s + l.valor_cents, 0) });
  });
});

describe("o endereço diz os filtros", () => {
  it("só os filtros ligados; o mês atual não aparece (é o padrão)", () => {
    const f = lerFiltros(v, {});
    expect(buscaDoExtrato(f)).toBe("");
    expect(buscaDoExtrato({ ...f, direcao: "saida", distribuicao: "so" })).toBe("?direcao=saida&distribuicao=so");
  });

  it("ida e volta: o endereço montado lê os mesmos filtros", () => {
    const f = lerFiltros(v, { periodo: "12m", q: "aluguel", fonte: "pluggy_conta", conferencia: "conferido", soma: "na_soma", dobra: "1" });
    const p = Object.fromEntries(new URLSearchParams(buscaDoExtrato(f)));
    expect(lerFiltros(v, p)).toEqual(f);
  });

  it("datas livres (vindas do mês a mês) continuam no endereço", () => {
    const f = lerFiltros(v, { de: "2026-09-01", ate: "2026-09-30", soma: "na_soma" });
    expect(buscaDoExtrato(f)).toBe("?de=2026-09-01&ate=2026-09-30&soma=na_soma");
  });
});
