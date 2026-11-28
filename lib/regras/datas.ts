import type { DataISO, InstanteISO } from "./tipos";

const DIA_MS = 86_400_000;
const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Dia em ms UTC (meia-noite), sem fuso para atrapalhar. */
function emMs(d: DataISO): number {
  const m = RE_DATA.exec(d);
  if (!m) throw new Error(`data inválida: ${d}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function deMs(ms: number): DataISO {
  return new Date(ms).toISOString().slice(0, 10);
}

export function dataValida(d: unknown): d is DataISO {
  if (typeof d !== "string" || !RE_DATA.test(d)) return false;
  return deMs(emMs(d)) === d;
}

/** b − a, em dias de calendário. */
export function diasEntre(a: DataISO, b: DataISO): number {
  return Math.round((emMs(b) - emMs(a)) / DIA_MS);
}

export function somarDias(d: DataISO, n: number): DataISO {
  return deMs(emMs(d) + n * DIA_MS);
}

/** O fuso do escritório é UTC-3 o ano todo (sem horário de verão). */
export function dataNoFuso(instante: InstanteISO): DataISO {
  const ms = Date.parse(instante);
  if (Number.isNaN(ms)) throw new Error(`instante inválido: ${instante}`);
  return deMs(ms - 3 * 3_600_000);
}

export function horasEntre(a: InstanteISO, b: InstanteISO): number {
  return (Date.parse(b) - Date.parse(a)) / 3_600_000;
}

/** 'AAAA-MM' */
export function mesDe(d: DataISO): string {
  return d.slice(0, 7);
}

export function mesAnterior(mes: string, n = 1): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const total = a * 12 + (m - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function diaDaSemana(d: DataISO): number {
  return new Date(emMs(d)).getUTCDay(); // 0 = domingo
}

export function ehDiaUtil(d: DataISO, feriados: ReadonlySet<DataISO>): boolean {
  const s = diaDaSemana(d);
  return s !== 0 && s !== 6 && !feriados.has(d);
}

export function proximoDiaUtil(d: DataISO, feriados: ReadonlySet<DataISO>): DataISO {
  let x = d;
  for (let i = 0; i < 15 && !ehDiaUtil(x, feriados); i++) x = somarDias(x, 1);
  return x;
}

/** '20/10' */
export function ddmm(d: DataISO): string {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}`;
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** 'AAAA-MM' → 'setembro' */
export function nomeDoMes(mes: string): string {
  return MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
}

export function quandoTexto(quando: DataISO, hoje: DataISO): string {
  const n = diasEntre(hoje, quando);
  if (n <= 0) return "hoje";
  if (n === 1) return "amanhã";
  return `a partir de ${ddmm(quando)}`;
}
