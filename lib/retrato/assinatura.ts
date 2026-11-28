import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Protocolo do envio (o coletor da VPS assina igual — coletor.mjs, função enviar):
 *   x-retrato-carimbo:    segundos Unix do envio
 *   x-retrato-assinatura: sha256=<hex de HMAC-SHA256(segredo, carimbo + "." + corpo)>
 * O corpo assinado são os BYTES recebidos (gzip ou JSON puro).
 */
export const JANELA_DO_CARIMBO_S = 300;

export type ResultadoDaAssinatura = { ok: true } | { ok: false; motivo: string };

export function assinar(segredo: string, carimbo: string, corpo: Uint8Array): string {
  return createHmac("sha256", segredo).update(`${carimbo}.`).update(corpo).digest("hex");
}

export function conferirAssinatura(opts: {
  segredo: string | undefined;
  carimbo: string | null;
  assinatura: string | null;
  corpo: Uint8Array;
  agoraS: number;
}): ResultadoDaAssinatura {
  const { segredo, carimbo, assinatura, corpo, agoraS } = opts;
  if (!segredo || segredo.length < 32) return { ok: false, motivo: "segredo não configurado no painel" };
  if (!carimbo || !/^\d{9,11}$/.test(carimbo)) return { ok: false, motivo: "carimbo ausente ou inválido" };
  if (Math.abs(agoraS - Number(carimbo)) > JANELA_DO_CARIMBO_S) return { ok: false, motivo: "carimbo fora da janela de 5 min" };
  const m = /^sha256=([0-9a-f]{64})$/.exec(assinatura ?? "");
  if (!m?.[1]) return { ok: false, motivo: "assinatura ausente ou mal formada" };
  const esperado = Buffer.from(assinar(segredo, carimbo, corpo), "hex");
  const recebido = Buffer.from(m[1], "hex");
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) {
    return { ok: false, motivo: "assinatura não confere" };
  }
  return { ok: true };
}
