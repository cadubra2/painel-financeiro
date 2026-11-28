/** Datas e nomes usados pelas telas (o cálculo do caixa mora em lib/visao/contas.ts). */

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MESES_POR_EXTENSO = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function diaNoEscritorio(instante: string): string {
  return new Date(Date.parse(instante) - 3 * 3600_000).toISOString().slice(0, 10);
}

export function mesAnterior(mes: string, n = 1): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const t = a * 12 + (m - 1) - n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export function rotuloDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return `${MESES[m - 1]}/${a}`;
}

/** "2026-10" → "outubro de 2026" (os títulos das telas dizem o mês assim). */
export function mesPorExtenso(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return `${MESES_POR_EXTENSO[m - 1]} de ${a}`;
}

/** "CO - Salários" → "Salários"; "CO__Custos_Operacionais" → "Custos Operacionais". */
export function limparNome(s: string): string {
  return s.replace(/^[A-Z]{2,3}\s*-\s*/, "").replace(/^[A-Z]{2,3}__/, "").replace(/_/g, " ").trim() || "Sem categoria";
}
