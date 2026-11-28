/** Formatos para a tela. Dinheiro chega em centavos. */
export function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Sem centavos, para números grandes em cartão. */
export function reaisCurto(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

/** '2026-10-05' → '05/10' (ou '05/10/2025' se o ano for outro que o de referência). */
export function dia(d: string | null | undefined, anoDeReferencia?: string): string {
  if (!d) return "—";
  const [a, m, dd] = d.slice(0, 10).split("-");
  return anoDeReferencia && a !== anoDeReferencia ? `${dd}/${m}/${a}` : `${dd}/${m}`;
}

/** Instante → '15/10 às 23:05' no horário do escritório. */
export function quando(instante: string | null | undefined): string {
  if (!instante) return "—";
  const t = new Date(instante);
  if (Number.isNaN(t.getTime())) return "—";
  const f = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Fortaleza",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(t);
  const p = (tipo: string) => f.find((x) => x.type === tipo)?.value ?? "";
  return `${p("day")}/${p("month")} às ${p("hour")}:${p("minute")}`;
}

/** Quanto tempo passou, em português de gente: 'agora', 'há 4 min', 'há 2 h', 'há 3 dias'. */
export function haQuanto(instante: string | null | undefined, agora: number): string {
  if (!instante) return "nunca";
  const min = Math.floor((agora - Date.parse(instante)) / 60_000);
  if (Number.isNaN(min)) return "—";
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.floor(h / 24)} dias`;
}

export function atrasoTexto(dias: number): string {
  if (dias > 0) return dias === 1 ? "vencido há 1 dia" : `vencido há ${dias} dias`;
  if (dias === 0) return "vence hoje";
  return dias === -1 ? "vence amanhã" : `vence em ${-dias} dias`;
}

const COMPACTO = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 });

/** Para eixos e frases curtas: 4.882.180 centavos → "R$ 48,8 mil". */
export function reaisCompacto(centavos: number): string {
  return COMPACTO.format(centavos / 100).replace(/ /g, " ");
}

/** 0,4882 → "49%". */
export function porcento(fracao: number): string {
  return `${Math.round(fracao * 100)}%`;
}
