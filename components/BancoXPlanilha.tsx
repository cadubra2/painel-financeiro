import Link from "next/link";
import { Aviso, Cartao, Secao } from "@/components/ui";
import { dia, reais } from "@/lib/formato";
import { veredito, type BancoXPlanilha, type LadoALado } from "@/lib/visao/diferencas";

/** "a planilha vai até 14/10", ou as duas datas quando Entradas e Saídas param em dias diferentes. */
export function planilhaVaiAte(b: BancoXPlanilha, ano: string): string {
  const { entradas, saidas } = b.planilha_vai_ate;
  if (!entradas && !saidas) return "a planilha ainda não tem linha lançada";
  if (entradas === saidas) return `a planilha vai até ${dia(entradas, ano)}`;
  return `a planilha de Entradas vai até ${dia(entradas, ano)} e a de Saídas, até ${dia(saidas, ano)}`;
}

/** Na tela Agora: o mês, banco × planilha, e se dá certo. O detalhe linha a linha fica na aba Diferenças. */
export function ResumoBancoXPlanilha({ b, ano, href }: { b: BancoXPlanilha; ano: string; href: string }) {
  const v = veredito(b);
  const comAcao = b.diferencas.filter((d) => d.pede_acao || d.motivo === "alfa_do_mes" || d.motivo === "cartao_fatura");
  return (
    <Secao
      titulo="Banco × planilha"
      id="banco-x-planilha"
      descricao={`O extrato do Mercado Pago, o banco do escritório, contra o que a Júlia lançou na planilha. De ${dia(b.de, ano)} a ${dia(b.ate, ano)}; ${planilhaVaiAte(b, ano)}.`}
    >
      <Link href={href} className="block">
        <Aviso tom={v.tom}>
          {v.texto} <span className="font-semibold">Ver as diferenças →</span>
        </Aviso>
      </Link>
      <Cartao className="mt-3 overflow-x-auto p-0">
        <table className="numero w-full text-[13px] sm:text-sm">
          <caption className="sr-only">Mercado Pago no mês: o que entrou e saiu no banco e na planilha</caption>
          <thead>
            <tr className="border-b border-borda text-left text-xs text-fraco">
              <th scope="col" className="px-2 py-2 font-medium sm:px-3">
                Mercado Pago
              </th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                No banco
              </th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                Na planilha
              </th>
              <th scope="col" className="px-2 py-2 text-right font-medium sm:px-3">
                Diferença
              </th>
            </tr>
          </thead>
          <tbody>
            <Linha rotulo="Entrou" l={b.mercado_pago.entradas} />
            <Linha rotulo="Saiu" l={b.mercado_pago.saidas} />
          </tbody>
        </table>
      </Cartao>
      <p className="mt-2 text-xs text-fraco">
        No banco, a saída do cartão é o pagamento da fatura; na planilha, as compras dela. A diferença se explica pelos motivos abaixo.
      </p>
      {comAcao.length > 0 && (
        <ul className="mt-3 grid gap-1.5 text-sm">
          {comAcao.map((d) => (
            <li key={d.motivo}>
              <Link href={`${href}#${d.motivo}`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 underline-offset-2 hover:underline">
                <span className="min-w-0 break-words text-texto">{d.titulo}</span>
                <span className="numero text-fraco">
                  {d.motivo === "alfa_do_mes" && b.alfa ? `soma ${reais(b.alfa.soma_cents)}` : `${d.linhas.length} · ${reais(d.valor_cents)}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {b.outros.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold text-fraco">Só na planilha (o painel não tem o extrato):</p>
          <ul className="mt-1 grid gap-1 text-sm">
            {b.outros.map((o) => (
              <li key={o.nome} className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="min-w-0 break-words text-texto">
                  {o.nome} <span className="text-xs text-fraco">· {o.nota}</span>
                </span>
                <span className="numero text-fraco">
                  {[o.entrou > 0 && `entrou ${reais(o.entrou)}`, o.saiu > 0 && `saiu ${reais(o.saiu)}`].filter(Boolean).join(" · ") || "—"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Secao>
  );
}

function Linha({ rotulo, l }: { rotulo: string; l: LadoALado }) {
  const d = l.banco - l.planilha;
  return (
    <tr className="border-b border-borda last:border-0">
      <th scope="row" className="px-2 py-2.5 text-left font-semibold text-texto sm:px-3">
        {rotulo}
      </th>
      <td className="px-2 py-2.5 text-right whitespace-nowrap text-texto sm:px-3">
        {reais(l.banco)}
        <span className="block text-xs text-fraco">{l.linhas_banco} linhas</span>
      </td>
      <td className="px-2 py-2.5 text-right whitespace-nowrap text-texto sm:px-3">
        {reais(l.planilha)}
        <span className="block text-xs text-fraco">{l.linhas_planilha} linhas</span>
      </td>
      <td className="px-2 py-2.5 text-right font-semibold whitespace-nowrap text-texto sm:px-3">
        {d === 0 ? "0" : `${d > 0 ? "+ " : "− "}${reais(Math.abs(d))}`}
        <span className="block text-xs font-normal text-fraco">{d > 0 ? "a mais no banco" : d < 0 ? "a mais na planilha" : "igual"}</span>
      </td>
    </tr>
  );
}
