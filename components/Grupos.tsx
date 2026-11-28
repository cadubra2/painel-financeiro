import Link from "next/link";
import { Barra, Cartao, Vazio } from "@/components/ui";
import { reaisCurto } from "@/lib/formato";
import type { Grupo } from "@/lib/visao/contas";

/**
 * Lista "nome · valor · parte do total", maior primeiro e o "Sem …" no fim. Cada linha leva ao Extrato
 * com as linhas que somaram aquele valor. Até `limite` linhas; o resto vira "outros".
 */
export function ListaDeGrupos({
  grupos,
  link,
  limite = 12,
  vazio = "Nada nesse período.",
}: {
  grupos: Grupo[];
  link?: (g: Grupo) => string | null;
  limite?: number;
  vazio?: string;
}) {
  if (grupos.length === 0) return <Vazio>{vazio}</Vazio>;
  const comNome = grupos.filter((g) => !g.sem);
  const sem = grupos.filter((g) => g.sem);
  const mostrados = comNome.slice(0, limite);
  const resto = comNome.slice(limite);
  const outros = resto.length > 0 ? { total: resto.reduce((t, g) => t + g.total, 0), parte: resto.reduce((t, g) => t + g.parte, 0), n: resto.length } : null;

  return (
    <Cartao className="p-0">
      <ul className="divide-y divide-borda">
        {[...mostrados, ...sem].map((g) => {
          const href = link?.(g) ?? null;
          const corpo = (
            <>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className={`min-w-0 font-medium break-words ${g.sem ? "text-fraco italic" : "text-texto"}`}>{g.nome}</span>
                <span className="numero shrink-0 font-semibold text-texto">{reaisCurto(g.total)}</span>
              </div>
              <Barra parte={g.parte} />
              <p className="numero mt-1 text-xs text-fraco">
                {Math.round(g.parte * 100)}% · {g.linhas} {g.linhas === 1 ? "linha" : "linhas"}
              </p>
            </>
          );
          return (
            <li key={`${g.sem}-${g.chave}`}>
              {href ? (
                <Link href={href} className="block px-4 py-3 hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-marca">
                  {corpo}
                </Link>
              ) : (
                <div className="px-4 py-3">{corpo}</div>
              )}
            </li>
          );
        })}
        {outros && (
          <li className="px-4 py-3 text-sm text-fraco">
            Mais {outros.n} com valores menores, somando <span className="numero font-semibold">{reaisCurto(outros.total)}</span> (
            {Math.round(outros.parte * 100)}%). Use a busca do Extrato.
          </li>
        )}
      </ul>
    </Cartao>
  );
}
