import { mesAnterior, mesPorExtenso } from "@/lib/caixa";
import { dia } from "@/lib/formato";
import { ehPeriodo, fimDoMes, periodoDe, type ChaveDoPeriodo, type Periodo } from "./contas";
import type { Visao } from "./tipos";

/**
 * Toda tela abre no MÊS ATUAL (16/10: "quero que ele mostre SÓ DO MÊS"). Os outros
 * períodos continuam nos chips; o título diz o mês por extenso.
 */

/** Os períodos das abas Entradas e Saídas (o Extrato tem mais). */
export const PERIODOS_DAS_ABAS: ChaveDoPeriodo[] = ["mes", "mes-passado", "3m", "12m"];

const CURTO: Partial<Record<ChaveDoPeriodo, string>> = { mes: "Este mês", "mes-passado": "Mês passado", "3m": "3 meses", "12m": "12 meses" };

export function periodoDaAba(v: Visao, bruto: string | string[] | undefined): { chave: ChaveDoPeriodo; periodo: Periodo } {
  const x = Array.isArray(bruto) ? bruto[0] : bruto;
  const chave = ehPeriodo(x) && PERIODOS_DAS_ABAS.includes(x) ? x : "mes";
  return { chave, periodo: periodoDe(v, chave) };
}

/** `ancora` leva de volta à seção dos chips quando eles não estão no topo da tela. */
export function chipsDoPeriodo(caminho: string, ancora = "") {
  const h = ancora ? `#${ancora}` : "";
  return PERIODOS_DAS_ABAS.map((k) => ({ chave: k, texto: CURTO[k] ?? k, href: k === "mes" ? `${caminho}${h}` : `${caminho}?periodo=${k}${h}` }));
}

/** Um mês só: do dia 1º ao fim dele, ou até hoje no mês corrente. */
function mesInteiro(v: Visao, p: { de: string; ate: string }): string | null {
  const m = p.de.slice(0, 7);
  if (p.de !== `${m}-01` || p.ate.slice(0, 7) !== m) return null;
  return p.ate === fimDoMes(m) || (p.ate === v.hoje && p.ate !== p.de) ? m : null;
}

/** O período para o título: "outubro de 2026" quando é um mês só, senão o rótulo ("3 meses (ago/2026 a out/2026)"). */
export function nomeDoPeriodo(v: Visao, p: Periodo): string {
  const m = mesInteiro(v, p);
  return m ? mesPorExtenso(m) : p.rotulo;
}

/** "Entradas de outubro de 2026"; fora de um mês só, "Entradas · 3 meses (…)". */
export function tituloDaTela(tela: string, v: Visao, p: Periodo): string {
  return mesInteiro(v, p) ? `${tela} de ${nomeDoPeriodo(v, p)}` : `${tela} · ${p.rotulo}`;
}

/** "De 01/10 a 16/10 (hoje)". */
export function faixaDoPeriodo(v: Visao, p: { de: string; ate: string }): string {
  if (p.de === "0000-01-01") return "Tudo o que veio no retrato";
  const ano = v.hoje.slice(0, 4);
  return `De ${dia(p.de, ano)} a ${dia(p.ate, ano)}${p.ate === v.hoje ? " (hoje)" : ""}`;
}

// ————————————————————————————————————————— A receber: o mês pelo vencimento

export const JANELAS_DO_A_RECEBER = {
  mes: "Este mês",
  antes: "Meses anteriores",
  depois: "Meses seguintes",
  tudo: "Tudo em aberto",
} as const;
export type ChaveDaJanela = keyof typeof JANELAS_DO_A_RECEBER;

export interface Janela {
  chave: ChaveDaJanela;
  de: string;
  ate: string;
  /** Para o título: "outubro de 2026", "antes de outubro de 2026"… */
  nome: string;
}

/** O mês inteiro (até o último dia: o que vence depois de hoje também é do mês), antes dele, depois dele ou tudo. */
export function janelaDoAReceber(v: Visao, bruto: string | string[] | undefined): Janela {
  const x = Array.isArray(bruto) ? bruto[0] : bruto;
  const chave: ChaveDaJanela = x && Object.hasOwn(JANELAS_DO_A_RECEBER, x) ? (x as ChaveDaJanela) : "mes";
  const mes = v.hoje.slice(0, 7);
  const extenso = mesPorExtenso(mes);
  switch (chave) {
    case "mes":
      return { chave, de: `${mes}-01`, ate: fimDoMes(mes), nome: extenso };
    case "antes":
      return { chave, de: "0000-01-01", ate: fimDoMes(mesAnterior(mes)), nome: `antes de ${extenso}` };
    case "depois":
      return { chave, de: `${mesAnterior(mes, -1)}-01`, ate: "9999-12-31", nome: `depois de ${extenso}` };
    case "tudo":
      return { chave, de: "0000-01-01", ate: "9999-12-31", nome: "tudo em aberto" };
  }
}

/** Sem data, o item só aparece em "Tudo em aberto". */
export function naJanela(data: string | null | undefined, j: Janela): boolean {
  if (!data) return j.chave === "tudo";
  return data >= j.de && data <= j.ate;
}

export function chipsDaJanela(caminho: string) {
  return (Object.keys(JANELAS_DO_A_RECEBER) as ChaveDaJanela[]).map((k) => ({
    chave: k,
    texto: JANELAS_DO_A_RECEBER[k],
    href: k === "mes" ? caminho : `${caminho}?periodo=${k}`,
  }));
}
