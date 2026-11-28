/** Conferências de texto compartilhadas pelos testes. */

/** Exatamente UMA frase: termina em ponto e não tem outro fim de frase no meio. */
export function umaFrase(s: string): boolean {
  const t = s.trim();
  if (!/[.!?]$/.test(t)) return false;
  const fins = t.match(/[.!?](?=\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ]|$)/g) ?? [];
  return fins.length === 1;
}

/**
 * Palavras que NUNCA podem aparecer como instrução de cobrança (Código de Ética da OAB / CDC art. 42):
 * ameaçar, expor, negativar, protestar, "sujar o nome", cobrar de terceiros.
 */
export const PROIBIDAS_NA_INSTRUCAO = [
  /amea[çc]/i,
  /\bexp(or|onha)\b/i,
  /negativ/i,
  /\bprotest/i,
  /serasa|spc\b/i,
  /nome sujo|sujar o nome/i,
  /\bvizinh|\bparente|\bfamiliar|\bchefe|\bempregador/i,
  /redes? sociai?s|grupo d[ae] fam[íi]lia|status do whats/i,
  /urgente!|última chance/i,
];
