import { filtrarLinhas, noPeriodo, totais, type FiltrosDoExtrato, type Totais } from "./contas";
import type { LinhaDoExtrato, Visao } from "./tipos";

/**
 * EXTRATO COM TABELA (18/11/2026). O servidor manda as linhas do período escolhido; a busca, os filtros, a ordem e as
 * páginas correm no aparelho (TanStack Table), com a MESMA regra de filtro de antes (filtrarLinhas). O endereço
 * continua dizendo os filtros: os links das outras abas abrem o Extrato já filtrado, e dá para mandar o link a alguém.
 */

export { filtrarLinhas };

/** As linhas do período (o que o servidor manda para o aparelho). */
export function linhasDoPeriodo(v: Visao, f: Pick<FiltrosDoExtrato, "de" | "ate">): LinhaDoExtrato[] {
  return v.extrato.filter((l) => noPeriodo(l, f));
}

export interface TotaisDaTabela extends Totais {
  fora: { linhas: number; valor: number };
}

export function totaisDaTabela(linhas: LinhaDoExtrato[]): TotaisDaTabela {
  const fora = linhas.filter((l) => !l.na_soma);
  return { ...totais(linhas), fora: { linhas: fora.length, valor: fora.reduce((t, l) => t + l.valor_cents, 0) } };
}

/** "?direcao=saida&distribuicao=so": só o que está ligado. O mês atual é o padrão e não aparece. */
export function buscaDoExtrato(f: FiltrosDoExtrato): string {
  const p = new URLSearchParams();
  const por = (k: string, x: string | boolean) => {
    if (x === "" || x === false) return;
    p.set(k, x === true ? "1" : x);
  };
  por("q", f.q);
  if (f.periodo === "livre") {
    if (f.de !== "0000-01-01") p.set("de", f.de);
    if (f.ate !== "9999-12-31") p.set("ate", f.ate);
  } else if (f.periodo !== "mes") p.set("periodo", f.periodo);
  por("fonte", f.fonte);
  por("direcao", f.direcao);
  por("categoria", f.categoria);
  por("cliente", f.cliente);
  por("advogado", f.advogado);
  por("area", f.area);
  por("conferencia", f.conferencia);
  por("soma", f.soma);
  por("distribuicao", f.distribuicao);
  por("dobra", f.dobra);
  por("confianca", f.confianca);
  por("lido_por", f.lido_por);
  const q = p.toString();
  return q ? `?${q}` : "";
}
