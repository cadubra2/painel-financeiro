import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { cookieConfere, modoDemonstracao, NOME_DO_COOKIE, tokenConfere } from "@/lib/link";
import { respostaNaoEncontrado } from "@/lib/nao-encontrado";

/**
 * Porta única. Sem o cookie do link secreto, TODA requisição recebe o mesmo
 * 404 — telas, API de leitura, arquivos do Next e endereços inexistentes.
 * Passam sem cookie só:
 *   - /p/<token>      (a própria porta; token errado também vira este 404)
 *   - POST /api/retrato (o coletor; só aceita HMAC)
 *   - /robots.txt     (bloqueia buscadores)
 * As telas e a API ainda conferem o cookie de novo (defesa em profundidade).
 */
const ABAS_QUE_SAIRAM: Record<string, string> = {
  "/cobrar": "/a-receber",
  "/melhorar": "/",
  "/captacao": "/entradas",
};

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/p/")) {
    // Token conferido aqui também, para o token errado sair pelo MESMO 404 dos outros.
    let candidato: string | null = null;
    try {
      candidato = decodeURIComponent(pathname.slice(3));
    } catch {
      candidato = null; // %XX malformado: 404 como os outros, nunca 500
    }
    return tokenConfere(candidato) ? NextResponse.next() : respostaNaoEncontrado();
  }
  if (pathname === "/api/retrato" && req.method === "POST") return NextResponse.next();
  if (pathname === "/robots.txt") return NextResponse.next();
  if (modoDemonstracao()) return NextResponse.next();
  if (cookieConfere(req.cookies.get(NOME_DO_COOKIE)?.value)) {
    // Abas que saíram (16/10/2026): quem guardou o endereço cai na aba que ficou no lugar. Só depois do
    // cookie, para quem não tem acesso continuar vendo o mesmo 404.
    const destino = ABAS_QUE_SAIRAM[pathname];
    if (destino) return NextResponse.redirect(new URL(destino, req.url));
    return NextResponse.next();
  }
  return respostaNaoEncontrado();
}
