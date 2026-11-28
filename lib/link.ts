import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Acesso por LINK SECRETO (decisão de 16/10/2026: sem login Google).
 *
 * - O token mora só na variável PAINEL_LINK_TOKEN da Vercel (32+ caracteres).
 * - /p/<token> confere o token em tempo constante e grava um cookie cujo valor
 *   é HMAC(token, rótulo): trocar o token invalida TODOS os cookies de uma vez.
 * - Sem cookie válido, tudo responde 404 — não "trancado", para não anunciar
 *   que o painel existe.
 */
export const NOME_DO_COOKIE = "__Host-painel";
export const TAMANHO_MINIMO_DO_TOKEN = 32;
/** 400 dias: o teto que os navegadores aceitam para um cookie. */
export const DURACAO_DO_COOKIE_S = 400 * 24 * 60 * 60;
const ROTULO = "painel-financeiro/acesso/v1";

export function tokenDoAmbiente(valor = process.env.PAINEL_LINK_TOKEN): string | null {
  const t = valor?.trim();
  return t && t.length >= TAMANHO_MINIMO_DO_TOKEN ? t : null;
}

/** Compara em tempo constante: os dois lados viram SHA-256 (tamanho igual) antes do timingSafeEqual. */
function iguais(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb);
}

export function tokenConfere(candidato: string | null | undefined, token = tokenDoAmbiente()): boolean {
  if (!token || !candidato) return false;
  return iguais(candidato, token);
}

export function valorDoCookie(token: string): string {
  return createHmac("sha256", token).update(ROTULO).digest("base64url");
}

/**
 * Modo demonstração: só em PRÉVIA da Vercel (nunca em produção) e só com
 * PAINEL_DEMO=1. Mostra o exemplo FALSO, nunca o retrato guardado; a prévia
 * continua atrás da proteção da Vercel.
 */
export function modoDemonstracao(): boolean {
  if (process.env.PAINEL_DEMO !== "1") return false;
  if (process.env.VERCEL_ENV === "production") return false;
  if (process.env.NODE_ENV === "production" && !process.env.VERCEL_ENV) return false;
  return true;
}

export function cookieConfere(valor: string | null | undefined, token = tokenDoAmbiente()): boolean {
  if (!token || !valor) return false;
  return iguais(valor, valorDoCookie(token));
}
