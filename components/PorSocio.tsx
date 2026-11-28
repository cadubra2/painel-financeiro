import Link from "next/link";
import { Fragment } from "react";
import { Cartao } from "@/components/ui";
import { rotuloDoMes } from "@/lib/caixa";
import { reaisCurto } from "@/lib/formato";
import type { ContaDoSocio, LinhaDoSocio, PorSocio } from "@/lib/visao/contas";

/** 0,101 → "10,1%". */
export function porcento(x: number): string {
  return `${(x * 100).toFixed(1).replace(".", ",")}%`;
}

const QUEM_FECHOU_DE: Record<string, string> = {
  registro_do_ganho: "do ganho registrado no hub",
  captacao_da_planilha: "da captação da planilha",
  captacao_do_caso: "da captação do caso",
  captacao_do_grupo: "da “Captação” escrita no grupo",
};

/** "quem fechou veio da captação da planilha em 844 entradas e da captação do caso em 1". */
export function deOndeVeioQuemFechou(p: PorSocio): string | null {
  const partes = Object.entries(p.quem_fechou_de)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${QUEM_FECHOU_DE[k] ?? `de ${k}`} em ${n} ${n === 1 ? "entrada" : "entradas"}`);
  if (partes.length === 0) return null;
  return `“Quem fechou” veio ${partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`}.`;
}

function Celula({ c, total, href }: { c: ContaDoSocio; total: number; href?: string | null }) {
  const valor = <span className="font-semibold text-texto">{reaisCurto(c.cents)}</span>;
  return (
    <td className="px-1.5 py-2.5 text-right whitespace-nowrap sm:px-3">
      {href && c.pagamentos > 0 ? (
        <Link href={href} className="underline-offset-2 hover:underline">
          {valor}
        </Link>
      ) : (
        valor
      )}
      <span className="block text-xs text-fraco">
        {total > 0 ? porcento(c.cents / total) : "—"} · {c.pagamentos} pag.
      </span>
    </td>
  );
}

function Linhas({ linhas, total, linkDoAdvogado }: { linhas: LinhaDoSocio[]; total: number; linkDoAdvogado?: (nome: string) => string }) {
  return linhas.map((l) => (
    <tr key={l.nome} className="border-b border-borda last:border-0">
      <th scope="row" className={`px-1.5 py-2.5 text-left sm:px-3 ${l.grupo === "socio" ? "font-semibold text-texto" : "font-normal text-fraco"}`}>
        {l.nome}
      </th>
      <Celula c={l.pelo_advogado} total={total} href={l.grupo === "socio" && linkDoAdvogado ? linkDoAdvogado(l.nome) : null} />
      <Celula c={l.por_quem_fechou} total={total} />
    </tr>
  ));
}

function Cabeca() {
  return (
    <thead>
      <tr className="border-b border-borda text-left text-xs text-fraco">
        <th scope="col" className="px-1.5 py-2 font-medium sm:px-3">
          Sócio
        </th>
        <th scope="col" className="px-1.5 py-2 text-right font-medium sm:px-3">
          (a) Pelo advogado do caso
        </th>
        <th scope="col" className="px-1.5 py-2 text-right font-medium sm:px-3">
          (b) Por quem fechou
        </th>
      </tr>
    </thead>
  );
}

/** As duas contas lado a lado; cada coluna soma o total das entradas. */
export function TabelaPorSocio({ p, legenda, linkDoAdvogado }: { p: PorSocio; legenda: string; linkDoAdvogado?: (nome: string) => string }) {
  return (
    <Cartao className="overflow-x-auto p-0">
      <table className="numero w-full text-[13px] sm:text-sm">
        <caption className="sr-only">{legenda}</caption>
        <Cabeca />
        <tbody>
          <Linhas linhas={p.linhas} total={p.total.cents} linkDoAdvogado={linkDoAdvogado} />
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-borda bg-superficie-2">
            <th scope="row" className="px-1.5 py-2.5 text-left font-semibold text-texto sm:px-3">
              Total
            </th>
            <td className="px-1.5 py-2.5 text-right font-semibold whitespace-nowrap text-texto sm:px-3">{reaisCurto(p.total.cents)}</td>
            <td className="px-1.5 py-2.5 text-right font-semibold whitespace-nowrap text-texto sm:px-3">{reaisCurto(p.total.cents)}</td>
          </tr>
        </tfoot>
      </table>
    </Cartao>
  );
}

/** Mês a mês, numa tabela só: cada mês abre com quanto dele se atribuiu a um sócio. */
export function MesAMesPorSocio({ meses }: { meses: { mes: string; p: PorSocio }[] }) {
  return (
    <Cartao className="overflow-x-auto p-0">
      <table className="numero w-full text-[13px] sm:text-sm">
        <caption className="sr-only">Entradas por sócio, mês a mês, pelas duas contas</caption>
        <Cabeca />
        <tbody>
          {meses.map(({ mes, p }) => (
            <Fragment key={mes}>
              <tr className="border-b border-borda bg-superficie-2">
                <th scope="colgroup" colSpan={3} className="px-1.5 py-2 text-left text-xs font-semibold text-texto sm:px-3">
                  {rotuloDoMes(mes)} ·{" "}
                  {p.total.pagamentos === 0
                    ? "nenhuma entrada"
                    : `entrou ${reaisCurto(p.total.cents)} · atribuído a sócio: (a) ${porcento(p.atribuido.pelo_advogado)} · (b) ${porcento(p.atribuido.por_quem_fechou)}`}
                </th>
              </tr>
              {p.total.pagamentos > 0 && <Linhas linhas={p.linhas} total={p.total.cents} />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </Cartao>
  );
}
