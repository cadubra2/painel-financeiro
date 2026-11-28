/** Endereço do Extrato já filtrado (as outras abas apontam para as linhas que somaram cada número). */
export function linkDoExtrato(filtros: Record<string, string | number | boolean | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    p.set(k, v === true ? "1" : String(v));
  }
  const q = p.toString();
  return q ? `/extrato?${q}` : "/extrato";
}
