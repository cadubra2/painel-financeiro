import { Aviso, Cartao, Numero, Secao, Selo, Vazio, type Tom } from "@/components/ui";
import { mesPorExtenso } from "@/lib/caixa";
import { dia, reais } from "@/lib/formato";
import { linkDoExtrato } from "@/lib/visao/links";
import { taxaDoMesEAnterior } from "@/lib/visao/taxa-do-mercado-pago";
import type { OrigemDaTaxa, Visao } from "@/lib/visao/tipos";

const ORIGEM: Record<OrigemDaTaxa, { texto: string; tom: Tom; titulo: string }> = {
  descricao_do_hub: { texto: "Medida", tom: "bom", titulo: "Bruto e taxa informados pelo Mercado Pago no pagamento" },
  sem_diferenca: { texto: "Sem taxa", tom: "neutro", titulo: "O líquido é igual ao bruto (o Mercado Pago não reteve nada)" },
  pendente: { texto: "Pendente", tom: "atencao", titulo: "O pagamento ainda não tem o líquido: a taxa aparece quando for aprovado" },
  nao_medida: { texto: "Só o líquido", tom: "neutro", titulo: "Chegou pelo Pluggy só com o líquido: a taxa não é conhecida" },
};

/** Pedido da gestão (19/10): a taxa de cada recebimento do Mercado Pago como despesa, somada no mês. */
export function TaxaDoMercadoPago({ v }: { v: Visao }) {
  const { atual: t, anterior } = taxaDoMesEAnterior(v);
  const extenso = mesPorExtenso(t.mes);
  return (
    <Secao
      id="taxa-mercado-pago"
      titulo={`Taxa do Mercado Pago em ${extenso}`}
      descricao="O Mercado Pago deposita o líquido. A taxa é o que ele reteve de cada recebimento: aqui ela aparece como despesa. O “Entrou” acima já é o líquido, então a taxa não é descontada duas vezes."
    >
      {t.recebimentos.length === 0 ? (
        <Vazio>Nenhum recebimento do Mercado Pago neste mês até agora.</Vazio>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Numero rotulo={t.sem_medida.n > 0 ? "Recebido (bruto, medido)" : "Recebido (bruto)"} centavos={t.medidos.bruto_cents} href={linkDoExtrato({ periodo: "mes", fonte: "mercado_pago", direcao: "entrada" })} />
            <Numero
              rotulo={t.sem_medida.n > 0 ? "Taxa medida (despesa)" : "Taxa (despesa)"}
              centavos={t.medidos.taxa_cents}
              tom={t.medidos.taxa_cents > 0 ? "ruim" : "neutro"}
              detalhe={
                <>
                  {t.percentual !== null && <>{t.percentual.toLocaleString("pt-BR")}% do bruto · </>}
                  {t.medidos.com_taxa} de {t.medidos.n} {t.medidos.n === 1 ? "recebimento" : "recebimentos"} com taxa
                  {t.sem_medida.n > 0 && <> · {t.sem_medida.n} sem medida</>}
                </>
              }
            />
            <Numero rotulo="Caiu na conta (líquido)" centavos={t.medidos.liquido_cents} tom="bom" />
          </div>
          {/* Outubro/2026 medido na VPS: bruto R$ 21.090,00, taxa R$ 142,95 e 35 entradas sem taxa medida. A taxa acima é só dos medidos. */}
          {t.sem_medida.n > 0 && (
            <div className="mt-3">
              <Aviso tom="atencao">
                <strong>Parte da taxa não foi medida.</strong> Os números acima são só dos recebimentos medidos. Ficaram fora:{" "}
                <span className="numero">{t.sem_medida.n}</span> {t.sem_medida.n === 1 ? "recebimento" : "recebimentos"} sem taxa medida (
                <span className="numero">{reais(t.sem_medida.liquido_cents)}</span> líquido)
                {t.sem_medida.pendentes > 0 && <>: {t.sem_medida.pendentes} pendente{t.sem_medida.pendentes === 1 ? "" : "s"}</>}
                {t.sem_medida.so_o_liquido > 0 && (
                  <>
                    {t.sem_medida.pendentes > 0 ? " e " : ": "}
                    {t.sem_medida.so_o_liquido} que {t.sem_medida.so_o_liquido === 1 ? "chegou" : "chegaram"} só com o líquido
                  </>
                )}
                . A taxa real do mês pode ser maior.
              </Aviso>
            </div>
          )}
          {anterior.recebimentos.length > 0 && (
            <p className="mt-1 text-sm text-fraco">
              Em {mesPorExtenso(anterior.mes)}: <span className="numero">{reais(anterior.medidos.taxa_cents)}</span> de taxa em{" "}
              <span className="numero">{anterior.medidos.n}</span> {anterior.medidos.n === 1 ? "recebimento medido" : "recebimentos medidos"}.
            </p>
          )}
          <details className="mt-3 rounded-2xl border border-borda bg-superficie">
            <summary className="flex min-h-12 cursor-pointer items-center rounded-2xl px-4 py-2 font-semibold text-texto focus-visible:outline-2 focus-visible:outline-marca">
              Ver cada recebimento ({t.recebimentos.length})
            </summary>
            <Cartao className="overflow-x-auto rounded-t-none border-x-0 border-b-0 p-0">
              <table className="numero w-full text-[13px] sm:text-sm">
                <caption className="sr-only">Cada recebimento do Mercado Pago no mês: bruto, taxa e líquido</caption>
                <thead>
                  <tr className="border-b border-borda text-left text-xs text-fraco">
                    <th scope="col" className="px-2 py-2 font-medium sm:px-3">
                      Dia
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                      Bruto
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                      Taxa
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                      Líquido
                    </th>
                    <th scope="col" className="hidden px-2 py-2 font-medium sm:table-cell sm:px-3">
                      Origem
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {t.recebimentos.map((r) => {
                    const o = ORIGEM[r.origem];
                    return (
                      <tr key={r.id} className="border-b border-borda last:border-0">
                        <th scope="row" className="px-2 py-2 text-left font-normal whitespace-nowrap text-texto sm:px-3">
                          {dia(r.data)}
                          <span className="mt-0.5 block sm:hidden">
                            <Selo tom={o.tom} titulo={o.titulo}>
                              {o.texto}
                            </Selo>
                          </span>
                        </th>
                        <td className="px-2 py-2 text-right whitespace-nowrap text-texto sm:px-3">{r.bruto_cents !== null ? reais(r.bruto_cents) : "—"}</td>
                        <td className={`px-2 py-2 text-right whitespace-nowrap sm:px-3 ${r.taxa_cents ? "text-ruim" : "text-fraco"}`}>
                          {r.taxa_cents !== null ? (r.taxa_cents ? `− ${reais(r.taxa_cents)}` : reais(0)) : "—"}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap text-texto sm:px-3">{reais(r.liquido_cents)}</td>
                        <td className="hidden px-2 py-2 sm:table-cell sm:px-3">
                          <Selo tom={o.tom} titulo={o.titulo}>
                            {o.texto}
                          </Selo>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Cartao>
          </details>
          <p className="mt-2 text-xs text-fraco">
            Medido: o bruto e a taxa que o Mercado Pago informou em cada pagamento (o hub grava a diferença entre o valor da venda e o líquido).
            Suposições: “sem taxa” quando o hub não gravou diferença; a taxa conta no dia em que o cliente pagou, não no dia em que o dinheiro foi
            liberado; a taxa é o total retido (tarifa e parcelamento juntos, sem separar).
            {!t.origem_do_coletor && " Este retrato ainda não diz a origem de cada taxa: o painel deduziu pelos mesmos sinais."}
          </p>
        </>
      )}
    </Secao>
  );
}
