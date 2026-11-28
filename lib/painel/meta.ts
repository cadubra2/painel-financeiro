/**
 * META DO MÊS (versão 2 da Agora, 18/11/2026). A gestão ainda não definiu o valor: sem meta, o cartão da meta e as
 * linhas de meta dos gráficos somem e o resto funciona igual.
 *
 * Onde fica: a variável `PAINEL_META_MENSAL` da Vercel (Settings → Environment Variables), em REAIS, do jeito que se
 * escreve à mão. Depois de mudar, é preciso republicar (Deployments → Redeploy) para valer.
 *
 *   PAINEL_META_MENSAL=100000                              → R$ 100 mil todo mês
 *   PAINEL_META_MENSAL=100.000,00                          → o mesmo
 *   PAINEL_META_MENSAL=2026-11=100000; 2026-12=120000; padrao=90000
 *                                                         → um valor por mês; "padrao" vale para os outros meses
 *
 * Valor que não se entende (texto, zero, negativo) é ignorado: o painel fica sem meta em vez de quebrar.
 */

/** "R$ 100.000,50" → 10_000_050 centavos; null se não for um valor positivo. */
function reaisEmCentavos(bruto: string): number | null {
  let s = bruto.replace(/r\$/i, "").replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;
  if (s.includes(",")) {
    // Brasileiro: ponto separa milhar, vírgula separa centavos.
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "100.000": ponto de milhar.
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

/** A meta do mês 'AAAA-MM', em centavos, ou null (sem meta). */
export function lerMeta(bruto: string | undefined, mes: string): number | null {
  const x = bruto?.trim();
  if (!x) return null;
  if (!x.includes("=")) return reaisEmCentavos(x);
  let padrao: number | null = null;
  for (const parte of x.split(";")) {
    const [chave, valor] = parte.split("=").map((s) => s.trim());
    if (!chave || valor === undefined) continue;
    if (chave === mes) return reaisEmCentavos(valor);
    if (chave.toLowerCase() === "padrao" || chave.toLowerCase() === "padrão") padrao = reaisEmCentavos(valor);
  }
  return padrao;
}

/** Para as telas (servidor): a meta do mês de hoje. */
export function metaDaVercel(mes: string): number | null {
  return lerMeta(process.env.PAINEL_META_MENSAL, mes);
}
