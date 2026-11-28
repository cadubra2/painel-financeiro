"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/", rotulo: "Agora" },
  { href: "/extrato", rotulo: "Extrato" },
  { href: "/entradas", rotulo: "Entradas" },
  { href: "/saidas", rotulo: "Saídas" },
  { href: "/diferencas", rotulo: "Diferenças" },
  { href: "/a-receber", rotulo: "A receber" },
  { href: "/saude", rotulo: "Saúde dos dados" },
] as const;

type Aba = (typeof ABAS)[number]["href"];

export function Navegacao({ alertas, esconder = [] }: { alertas: Partial<Record<Aba, number>>; esconder?: readonly string[] }) {
  const caminho = usePathname();
  const abas = ABAS.filter((a) => !esconder.includes(a.href));
  // Classes inteiras (o Tailwind só gera as que aparecem escritas): 7 abas no modo completo, 5 no "só o grupo".
  const colunas = abas.length === ABAS.length ? "grid-cols-4 sm:grid-cols-7" : "grid-cols-3 sm:grid-cols-5";
  return (
    <nav aria-label="Seções do painel" className={`grid gap-1 rounded-xl bg-superficie-2 p-1 ${colunas}`}>
      {abas.map((a) => {
        const ativo = caminho === a.href;
        const n = alertas[a.href] ?? 0;
        return (
          <Link
            key={a.href}
            href={a.href}
            aria-current={ativo ? "page" : undefined}
            className={`flex min-h-12 flex-col items-center justify-center rounded-lg px-1 py-1.5 text-center text-[13px] leading-tight font-semibold sm:text-sm ${
              ativo ? "bg-superficie text-texto shadow-sm" : "text-fraco hover:text-texto"
            } focus-visible:outline-2 focus-visible:outline-marca`}
          >
            <span>{a.rotulo}</span>
            {n > 0 && (
              <span className="numero mt-0.5 rounded-full bg-ruim-fundo px-1.5 text-[11px] font-bold text-ruim" aria-label={`${n} problemas`}>
                {n}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
