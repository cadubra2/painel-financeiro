import "server-only";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { cookieConfere, modoDemonstracao, NOME_DO_COOKIE } from "@/lib/link";

export { modoDemonstracao };

export interface Acesso {
  demonstracao: boolean;
}

export async function temAcesso(): Promise<boolean> {
  const jar = await cookies();
  return cookieConfere(jar.get(NOME_DO_COOKIE)?.value);
}

/**
 * Para páginas: sem o cookie do link secreto, 404. O proxy.ts já barra antes
 * com o 404 único; isto é a segunda tranca, perto do dado.
 */
export async function exigirAcesso(): Promise<Acesso> {
  if (modoDemonstracao()) return { demonstracao: true };
  if (!(await temAcesso())) notFound();
  return { demonstracao: false };
}
