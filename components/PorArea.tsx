import { Fragment } from "react";
import { porcento } from "@/components/PorSocio";
import { Aviso, Cartao } from "@/components/ui";
import { rotuloDoMes } from "@/lib/caixa";
import { reaisCurto } from "@/lib/formato";
import { REGUA_DA_AREA, seloDaLigacao, type LinhaDaArea, type PorArea, type ReguaDaArea } from "@/lib/visao/por-area";

/** A ordem das réguas, para quem lê a tela. */
export const ORDEM_DAS_REGUAS =
  "Para achar o sócio de cada entrada, nesta ordem: 1º o advogado responsável do caso; 2º quem fechou (a captação da planilha); 3º o Moskit (chega com o contrato 2.2.0 do coletor). Diego = Imobiliário, Marcos = Administrativo, Tiago = Educacional. Caso de outra área (Médico, Família, Consumidor…) ou sem sócio vai pela área do caso; sem nenhum dos dois, “Área não identificada”.";

/** {advogado: 2, quem_fechou: 1} → "advogado do caso 2 · quem fechou 1", na ordem da régua. */
export function reguasDaLinha(r: LinhaDaArea["reguas"]): string {
  return (Object.keys(REGUA_DA_AREA) as ReguaDaArea[])
    .filter((k) => (r[k] ?? 0) > 0)
    .map((k) => `${REGUA_DA_AREA[k]} ${r[k]}`)
    .join(" · ");
}

/** O aviso do quanto ficou atribuído a um sócio; o restante não tem advogado identificado. */
export function AvisoDoAtribuido({ p, nome }: { p: PorArea; nome: string }) {
  if (p.total.pagamentos === 0) return null;
  return (
    <Aviso tom={p.atribuido < 0.5 ? "atencao" : "info"}>
      Em {nome}, <strong className="numero">{porcento(p.atribuido)}</strong> do faturamento ficou atribuído a um sócio. O restante (
      <span className="numero">{reaisCurto(Math.round(p.total.cents * (1 - p.atribuido)))}</span>) não tem advogado identificado: vai pela área do
      caso, quando há, ou fica em “Área não identificada”.
    </Aviso>
  );
}

function Linhas({ linhas, total }: { linhas: LinhaDaArea[]; total: number }) {
  return linhas.map((l) => (
    <tr key={l.area} className="border-b border-borda last:border-0">
      <th scope="row" className="px-1.5 py-2.5 text-left align-top sm:px-3">
        <span className={l.socio ? "font-semibold text-texto" : "font-normal text-texto"}>{l.area}</span>
        {l.socio && <span className="font-normal text-fraco"> · {l.socio}</span>}
        {l.conta.pagamentos > 0 && <span className="block text-xs font-normal text-fraco">pela régua: {reguasDaLinha(l.reguas)}</span>}
        {l.ligadas.pagamentos > 0 && (
          <span className={`block text-xs font-normal ${l.ligadas.por.nome_parecido ? "text-atencao" : "text-fraco"}`}>
            {seloDaLigacao(l.ligadas.por)} (<span className="numero">{reaisCurto(l.ligadas.cents)}</span>)
          </span>
        )}
      </th>
      <td className="px-1.5 py-2.5 text-right align-top whitespace-nowrap sm:px-3">
        <span className="font-semibold text-texto">{reaisCurto(l.conta.cents)}</span>
        <span className="block text-xs text-fraco">
          {total > 0 ? porcento(l.conta.cents / total) : "—"} · {l.conta.pagamentos} pag.
        </span>
      </td>
    </tr>
  ));
}

function Cabeca() {
  return (
    <thead>
      <tr className="border-b border-borda text-left text-xs text-fraco">
        <th scope="col" className="px-1.5 py-2 font-medium sm:px-3">
          Área · sócio responsável
        </th>
        <th scope="col" className="px-1.5 py-2 text-right font-medium sm:px-3">
          Recebido
        </th>
      </tr>
    </thead>
  );
}

export function TabelaPorArea({ p, legenda }: { p: PorArea; legenda: string }) {
  return (
    <Cartao className="overflow-x-auto p-0">
      <table className="numero w-full text-[13px] sm:text-sm">
        <caption className="sr-only">{legenda}</caption>
        <Cabeca />
        <tbody>
          <Linhas linhas={p.linhas} total={p.total.cents} />
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-borda bg-superficie-2">
            <th scope="row" className="px-1.5 py-2.5 text-left font-semibold text-texto sm:px-3">
              Total
            </th>
            <td className="px-1.5 py-2.5 text-right font-semibold whitespace-nowrap text-texto sm:px-3">{reaisCurto(p.total.cents)}</td>
          </tr>
        </tfoot>
      </table>
    </Cartao>
  );
}

/** Mês a mês, numa tabela só: cada mês abre com quanto entrou e quanto dele ficou atribuído a um sócio. */
export function MesAMesPorArea({ meses }: { meses: { mes: string; p: PorArea }[] }) {
  return (
    <Cartao className="overflow-x-auto p-0">
      <table className="numero w-full text-[13px] sm:text-sm">
        <caption className="sr-only">Faturamento por área, mês a mês</caption>
        <Cabeca />
        <tbody>
          {meses.map(({ mes, p }) => (
            <Fragment key={mes}>
              <tr className="border-b border-borda bg-superficie-2">
                <th scope="colgroup" colSpan={2} className="px-1.5 py-2 text-left text-xs font-semibold text-texto sm:px-3">
                  {rotuloDoMes(mes)} ·{" "}
                  {p.total.pagamentos === 0 ? "nenhuma entrada" : `entrou ${reaisCurto(p.total.cents)} · atribuído a sócio: ${porcento(p.atribuido)}`}
                </th>
              </tr>
              {p.total.pagamentos > 0 && <Linhas linhas={p.linhas.filter((l) => l.conta.pagamentos > 0)} total={p.total.cents} />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </Cartao>
  );
}
