import Link from "next/link";
import { Aviso, Cartao, Secao, Selo } from "@/components/ui";
import { dia, reais } from "@/lib/formato";
import { linkDoExtrato } from "@/lib/visao/links";
import { DIAS_DO_LOTE, ITENS_NA_LISTA, lancadaAteTexto, MEIO, type LadoDoMes, type LancadoXNaoLancado as Dados, type Parte } from "@/lib/visao/nao-lancado";

/**
 * Na tela Agora (19/10): o Entrou e o Saiu do mês separados em "lançado na planilha" e "passou no banco
 * e ainda não foi lançado", para o mês não parecer atrasado nem em dobro enquanto a Júlia não lança o lote.
 */
export function LancadoXNaoLancado({ n, ano }: { n: Dados; ano: string }) {
  const atrasadas = n.entradas.falta_lancar.atrasadas + n.saidas.falta_lancar.atrasadas;
  const valorAtrasado = n.entradas.falta_lancar.valor_atrasado + n.saidas.falta_lancar.valor_atrasado;
  const temAlfa = n.entradas.alfa_do_fim_do_mes.linhas > 0;
  const temDobro = n.entradas.em_dobro.linhas + n.saidas.em_dobro.linhas > 0;
  const lista = n.faltam.slice(0, ITENS_NA_LISTA);
  return (
    <Secao
      titulo="Lançado × falta lançar"
      id="lancado-x-nao-lancado"
      descricao={`A Júlia lança a planilha em lote, até ${DIAS_DO_LOTE} dias depois. O que passou no banco e ainda não tem linha já está no Entrou e no Saiu acima: aqui ele aparece separado.`}
    >
      <Cartao className="overflow-x-auto p-0">
        <table className="numero w-full text-[13px] sm:text-sm">
          <caption className="sr-only">Entradas e saídas do mês: o que já está na planilha e o que passou no banco e falta lançar</caption>
          <thead>
            <tr className="border-b border-borda text-left text-xs text-fraco">
              <th scope="col" className="px-2 py-2 font-medium sm:px-3">
                De {dia(n.de, ano)} a {dia(n.ate, ano)}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                Entrou
              </th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                Saiu
              </th>
            </tr>
          </thead>
          <tbody>
            <Linha rotulo="Lançado na planilha" e={n.entradas.lancado} s={n.saidas.lancado} />
            <LinhaDaPlanilha n={n} ano={ano} />
            <Linha rotulo="Passou no banco, falta lançar" e={n.entradas.falta_lancar} s={n.saidas.falta_lancar} destaque />
            {temAlfa && <Linha rotulo={`Assinaturas ALFA: vão numa linha só em ${dia(n.alfa_lancar_em, ano)}`} e={n.entradas.alfa_do_fim_do_mes} s={null} />}
            {temDobro && <Linha rotulo="Mesmo dinheiro contado duas vezes" e={n.entradas.em_dobro} s={n.saidas.em_dobro} />}
            <LinhaTotal e={n.entradas} s={n.saidas} />
          </tbody>
        </table>
      </Cartao>
      <ul className="mt-2 grid gap-1 text-xs text-fraco">
        <li>
          “Lançado na planilha” conta pelo valor do banco, até hoje, com a Obra. “Escrito na planilha” é a soma da própria planilha, o mesmo
          número do BI: 4. Entradas e 5. Saídas, sem a Obra e com o mês inteiro, inclusive o agendado para depois de hoje (que ainda não saiu do
          banco). Por isso os dois não batem entre si. Não entra no total.
        </li>
        {temAlfa && <li>As liberações das assinaturas ALFA no cartão do Mercado Pago não estão atrasadas: a linha delas é a do último dia do mês.</li>}
        {temDobro && (
          <li>
            “Contado duas vezes”: a mesma transação no Mercado Pago e no Pluggy, ou no banco e na planilha. Já está lançada; continua na soma até
            alguém conferir.{" "}
            <Link href="/diferencas" className="font-semibold text-marca underline-offset-2 hover:underline">
              Ver na aba Diferenças →
            </Link>
          </li>
        )}
      </ul>

      {n.faltam.length > 0 && (
        <div className="mt-3">
          {atrasadas > 0 && (
            <div className="mb-2">
              <Aviso tom="atencao">
                <strong className="numero">{atrasadas}</strong> {atrasadas === 1 ? "linha passou" : "linhas passaram"} dos {DIAS_DO_LOTE} dias do lote (
                <span className="numero">{reais(valorAtrasado)}</span>). As outras estão no prazo.
              </Aviso>
            </div>
          )}
          <Cartao className="p-0">
            <h3 className="px-4 pt-3 text-sm font-semibold text-texto">O que falta lançar</h3>
            <ul className="divide-y divide-borda">
              {lista.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                  <span className="min-w-0 text-texto">
                    <span className="numero">{dia(f.data, ano)}</span> · {MEIO[f.meio]} <span className="text-fraco">· {f.fonte}</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={`numero font-semibold whitespace-nowrap ${f.direcao === "entrada" ? "text-bom" : "text-texto"}`}>
                      {f.direcao === "entrada" ? "+ " : "− "}
                      {reais(f.valor_cents)}
                    </span>
                    {f.atrasado ? (
                      <Selo tom="atencao">atrasada</Selo>
                    ) : (
                      <Selo tom="neutro" titulo={f.vencimento ? `A fatura vence em ${dia(f.vencimento, ano)}` : undefined}>
                        {f.vencimento ? `fatura de ${dia(f.vencimento, ano)}` : `até ${dia(f.lancar_ate, ano)}`}
                      </Selo>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <p className="border-t border-borda px-4 py-2.5 text-sm">
              <Link
                href={linkDoExtrato({ periodo: "mes", conferencia: "nao_conferido", soma: "na_soma" })}
                className="font-semibold text-marca underline-offset-2 hover:underline"
              >
                {n.faltam.length > lista.length ? `Mostrando ${lista.length} de ${n.faltam.length}. Ver no Extrato →` : "Ver no Extrato →"}
              </Link>
            </p>
          </Cartao>
        </div>
      )}
    </Secao>
  );
}

function Valor({ p }: { p: Parte | null }) {
  if (!p) return <span className="text-fraco">—</span>;
  return (
    <>
      {reais(p.valor_cents)}
      {p.linhas > 0 && <span className="block text-xs font-normal text-fraco">{p.linhas === 1 ? "1 linha" : `${p.linhas} linhas`}</span>}
    </>
  );
}

function Linha({ rotulo, e, s, destaque = false }: { rotulo: string; e: Parte; s: Parte | null; destaque?: boolean }) {
  return (
    <tr className={`border-b border-borda ${destaque ? "bg-superficie-2" : ""}`}>
      <th scope="row" className="px-2 py-2.5 text-left font-semibold text-texto sm:px-3">
        {rotulo}
      </th>
      <td className="px-2 py-2.5 text-right whitespace-nowrap text-texto sm:px-3">
        <Valor p={e} />
      </td>
      <td className="px-2 py-2.5 text-right whitespace-nowrap text-texto sm:px-3">
        <Valor p={s} />
      </td>
    </tr>
  );
}

function LinhaDaPlanilha({ n, ano }: { n: Dados; ano: string }) {
  const ate = lancadaAteTexto(n.na_planilha.lancada_ate, ano);
  return (
    <tr className="border-b border-borda text-fraco">
      <th scope="row" className="px-2 py-2 pl-5 text-left font-normal sm:px-3 sm:pl-6">
        Escrito na planilha no mês <span className="whitespace-nowrap">(o número do BI)</span>
        <span className="block text-xs">{[ate, "não entra no total"].filter(Boolean).join(" · ")}</span>
      </th>
      <td className="px-2 py-2 text-right whitespace-nowrap sm:px-3">
        <Valor p={n.na_planilha.entradas} />
        <Agendado cents={n.na_planilha.entradas.agendado_cents} />
      </td>
      <td className="px-2 py-2 text-right whitespace-nowrap sm:px-3">
        <Valor p={n.na_planilha.saidas} />
        <Agendado cents={n.na_planilha.saidas.agendado_cents} />
      </td>
    </tr>
  );
}

/** A parte do Escrito agendada para depois de hoje: está na planilha e ainda não saiu do banco. */
function Agendado({ cents }: { cents: number }) {
  if (cents <= 0) return null;
  return <span className="block text-xs font-normal text-fraco">{reais(cents)} agendado</span>;
}

function LinhaTotal({ e, s }: { e: LadoDoMes; s: LadoDoMes }) {
  return (
    <tr>
      <th scope="row" className="px-2 py-2.5 text-left font-normal text-fraco sm:px-3">
        Total (o Entrou e o Saiu acima)
      </th>
      <td className="px-2 py-2.5 text-right whitespace-nowrap text-fraco sm:px-3">{reais(e.total.valor_cents)}</td>
      <td className="px-2 py-2.5 text-right whitespace-nowrap text-fraco sm:px-3">{reais(s.total.valor_cents)}</td>
    </tr>
  );
}
