import type { Centavos } from "./tipos";

/** 'R$ 1.500,00' — com espaço comum (não o   do Intl), para caber em teste e em texto. */
export function reais(c: Centavos): string {
  const negativo = c < 0;
  const abs = Math.round(Math.abs(c));
  const inteiro = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const cents = String(abs % 100).padStart(2, "0");
  return `${negativo ? "-" : ""}R$ ${inteiro},${cents}`;
}

/** 12.5 → '12,5%' */
export function porcento(p: number, casas = 1): string {
  return `${p.toFixed(casas).replace(".", ",")}%`;
}

export function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

export function emAberto(valor: Centavos, pago: Centavos | undefined | null): Centavos {
  return Math.max(0, Math.round(valor) - Math.round(pago ?? 0));
}
