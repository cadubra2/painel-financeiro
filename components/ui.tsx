import Link from "next/link";
import type { ReactNode } from "react";
import { reais } from "@/lib/formato";

export function Secao({ titulo, descricao, children, id }: { titulo: string; descricao?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="mt-6 scroll-mt-4" id={id}>
      <h2 className="text-lg font-semibold text-texto">{titulo}</h2>
      {descricao && <p className="mt-1 text-sm text-fraco">{descricao}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Cartao({ children, className = "" }: { children: ReactNode; className?: string }) {
  // p-4 por padrão; quem passa o próprio p-* fica só com ele (duas classes p-* brigam pela ordem do CSS).
  const espaco = /(^|\s)p-\d/.test(className) ? "" : "p-4";
  return <div className={`rounded-2xl border border-borda bg-superficie ${espaco} ${className}`}>{children}</div>;
}

export type Tom = "bom" | "atencao" | "ruim" | "info" | "neutro";

const TONS: Record<Tom, string> = {
  bom: "bg-bom-fundo text-bom",
  atencao: "bg-atencao-fundo text-atencao",
  ruim: "bg-ruim-fundo text-ruim",
  info: "bg-info-fundo text-info",
  neutro: "bg-superficie-2 text-fraco",
};

export function Selo({ tom, children, titulo }: { tom: Tom; children: ReactNode; titulo?: string }) {
  return (
    <span title={titulo} className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${TONS[tom]}`}>
      {children}
    </span>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-borda p-4 text-sm text-fraco">{children}</p>;
}

export function Aviso({ tom = "info", children }: { tom?: Tom; children: ReactNode }) {
  return (
    <p role={tom === "ruim" ? "alert" : "status"} className={`rounded-xl p-3 text-sm ${TONS[tom]}`}>
      {children}
    </p>
  );
}

export function AvisoDeErro({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-4 rounded-xl bg-ruim-fundo p-3 text-sm font-medium text-ruim">
      {children}
    </p>
  );
}

/** Dinheiro com sinal escrito (+ entrou, − saiu): a cor ajuda, mas nunca é o único sinal. */
export function Dinheiro({
  centavos,
  direcao,
  apagado = false,
  className = "",
}: {
  centavos: number;
  direcao?: "entrada" | "saida";
  /** Fora da soma: riscado e apagado (o selo "fora da soma" diz o mesmo em texto). */
  apagado?: boolean;
  className?: string;
}) {
  const sinal = direcao === "entrada" ? "+ " : direcao === "saida" ? "− " : centavos < 0 ? "− " : "";
  const cor = apagado ? "text-fraco line-through decoration-1" : direcao === "entrada" ? "text-bom" : direcao === "saida" ? "text-texto" : "";
  return <span className={`numero whitespace-nowrap ${cor} ${className}`}>{sinal + reais(Math.abs(centavos))}</span>;
}

/** Bloco de número (entrou, saiu, saldo…). */
export function Numero({
  rotulo,
  centavos,
  detalhe,
  tom = "neutro",
  href,
}: {
  rotulo: string;
  centavos: number;
  detalhe?: ReactNode;
  tom?: "bom" | "ruim" | "neutro";
  href?: string;
}) {
  const cor = tom === "bom" ? "text-bom" : tom === "ruim" ? "text-ruim" : "text-texto";
  const corpo = (
    <>
      <p className="text-sm font-medium text-fraco">{rotulo}</p>
      <p className={`numero mt-1 text-2xl font-semibold ${cor}`}>
        {centavos < 0 ? "− " : ""}
        {reais(Math.abs(centavos))}
      </p>
      {detalhe && <p className="numero mt-1 text-xs text-fraco">{detalhe}</p>}
    </>
  );
  return href ? (
    <Link
      href={href}
      className="block rounded-2xl border border-borda bg-superficie p-4 hover:border-marca focus-visible:outline-2 focus-visible:outline-marca"
    >
      {corpo}
    </Link>
  ) : (
    <Cartao>{corpo}</Cartao>
  );
}

/** Barra de uma série só (parte de um total). O valor vai escrito na linha; a barra é só apoio. */
export function Barra({ parte }: { parte: number }) {
  return (
    <div className="mt-1 h-2 rounded-full bg-superficie-2" aria-hidden>
      <div className="h-2 rounded-full bg-marca" style={{ width: `${Math.max(parte > 0 ? 2 : 0, Math.min(1, parte) * 100)}%` }} />
    </div>
  );
}

/** Escolha de período por links (funciona sem JavaScript). */
export function Chips({ itens, ativo, rotulo }: { itens: { chave: string; texto: string; href: string }[]; ativo: string; rotulo: string }) {
  return (
    <nav aria-label={rotulo} className="flex flex-wrap gap-2 text-sm">
      {itens.map((i) => (
        <Link
          key={i.chave}
          href={i.href}
          aria-current={i.chave === ativo ? "page" : undefined}
          className={`shrink-0 rounded-full px-3 py-1.5 font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-marca ${
            i.chave === ativo ? "bg-marca text-marca-texto" : "bg-superficie-2 text-fraco hover:text-texto"
          }`}
        >
          {i.texto}
        </Link>
      ))}
    </nav>
  );
}
