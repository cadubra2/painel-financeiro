import Link from "next/link";
import { planilhaVaiAte } from "@/components/BancoXPlanilha";
import { Aviso, Cartao, Chips, Dinheiro, Secao, Selo, Vazio } from "@/components/ui";
import { mesAnterior, mesPorExtenso } from "@/lib/caixa";
import { dia, reais } from "@/lib/formato";
import { carregarPainel } from "@/lib/painel/dados";
import { bancoXPlanilha, veredito, type Diferenca, type LinhaDaDiferenca } from "@/lib/visao/diferencas";
import { SO_NO_MODO_COMPLETO, soOGrupo } from "@/lib/visao/modo";

export const dynamic = "force-dynamic";

/** Acima disso a lista vem fechada (as liberações ALFA passam de 40 no mês). */
const ABERTA_ATE = 12;

const CHIPS = [
  { chave: "mes", texto: "Este mês", href: "/diferencas" },
  { chave: "mes-passado", texto: "Mês passado", href: "/diferencas?periodo=mes-passado" },
];

export default async function Diferencas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { visao: v } = await carregarPainel();
  // Banco × planilha não existe no modo "só o grupo": a aba some do menu, e quem chega por link antigo lê o porquê.
  if (soOGrupo(v)) {
    return (
      <Secao titulo="Diferenças">
        <Vazio>{SO_NO_MODO_COMPLETO}</Vazio>
      </Secao>
    );
  }
  const p = (await searchParams).periodo;
  const chave = (Array.isArray(p) ? p[0] : p) === "mes-passado" ? "mes-passado" : "mes";
  const mes = chave === "mes" ? v.hoje.slice(0, 7) : mesAnterior(v.hoje.slice(0, 7));
  const b = bancoXPlanilha(v, mes);
  const ano = v.hoje.slice(0, 4);
  const vd = veredito(b);
  const naConta = b.diferencas.filter((d) => d.na_conta && (d.na_conta.entradas !== 0 || d.na_conta.saidas !== 0));

  return (
    <>
      <Secao
        titulo={`Diferenças de ${mesPorExtenso(mes)}`}
        descricao={`Banco (Mercado Pago, o banco do escritório) × planilha, de ${dia(b.de, ano)} a ${dia(b.ate, ano)}${b.ate === v.hoje ? " (hoje)" : ""}; ${planilhaVaiAte(b, ano)}. Cada diferença com o motivo e o que fazer.`}
      >
        <Chips rotulo="Mês" ativo={chave} itens={CHIPS} />
        <div className="mt-3">
          <Aviso tom={vd.tom}>{vd.texto}</Aviso>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Conta titulo="Entrou" banco={b.mercado_pago.entradas.banco} planilha={b.mercado_pago.entradas.planilha} itens={naConta.map((d) => [d, d.na_conta!.entradas])} />
          <Conta titulo="Saiu" banco={b.mercado_pago.saidas.banco} planilha={b.mercado_pago.saidas.planilha} itens={naConta.map((d) => [d, d.na_conta!.saidas])} />
        </div>
        <p className="mt-2 text-xs text-fraco">
          {b.casou.linhas} {b.casou.linhas === 1 ? "transação do banco casou" : "transações do banco casaram"} com a planilha no valor e na data (
          {reais(b.casou.valor_cents)}). Diferença de até R$ 0,05 conta como casada. Sem CPF: só nomes como estão no banco e na planilha.
        </p>
      </Secao>

      {b.diferencas.length === 0 ? (
        <div className="mt-6">
          <Vazio>Nenhuma diferença neste mês.</Vazio>
        </div>
      ) : (
        b.diferencas.map((d) => <Motivo key={d.motivo} d={d} ano={ano} />)
      )}
    </>
  );
}

/** banco − planilha = a soma do que cada motivo explica. */
function Conta({ titulo, banco, planilha, itens }: { titulo: string; banco: number; planilha: number; itens: [Diferenca, number][] }) {
  const usados = itens.filter(([, c]) => c !== 0);
  const d = banco - planilha;
  return (
    <Cartao>
      <p className="text-sm font-semibold text-texto">{titulo}</p>
      <dl className="numero mt-1 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-sm">
        <dt className="text-fraco">No banco</dt>
        <dd className="text-right text-texto">{reais(banco)}</dd>
        <dt className="text-fraco">Na planilha</dt>
        <dd className="text-right text-texto">{reais(planilha)}</dd>
        <dt className="font-semibold text-texto">Diferença</dt>
        <dd className="text-right font-semibold text-texto">{sinal(d)}</dd>
      </dl>
      {usados.length > 0 && (
        <ul className="mt-2 grid gap-0.5 border-t border-borda pt-2 text-xs">
          {usados.map(([m, c]) => (
            <li key={m.motivo} className="flex justify-between gap-3">
              <a href={`#${m.motivo}`} className="min-w-0 break-words text-fraco underline-offset-2 hover:underline">
                {m.titulo.replace(/ \(.*\)$/, "")}
              </a>
              <span className="numero shrink-0 text-texto">{sinal(c)}</span>
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  );
}

const sinal = (c: number) => (c === 0 ? reais(0) : `${c > 0 ? "+ " : "− "}${reais(Math.abs(c))}`);

const TOM_DO_SELO = { ruim: "ruim", atencao: "atencao", info: "info", neutro: "neutro", bom: "bom" } as const;

function Motivo({ d, ano }: { d: Diferenca; ano: string }) {
  const lista = (
    <Cartao className="p-0">
      <ul className="divide-y divide-borda">
        {d.linhas.map((l, i) => (
          <Item key={`${l.id}-${i}`} l={l} ano={ano} />
        ))}
      </ul>
    </Cartao>
  );
  return (
    <Secao titulo={d.titulo} id={d.motivo}>
      <div className="flex flex-wrap items-center gap-2">
        <Selo tom={TOM_DO_SELO[d.tom]}>
          {d.linhas.length} {d.linhas.length === 1 ? "linha" : "linhas"}
        </Selo>
        {d.valor_cents > 0 && <span className="numero text-sm font-semibold text-texto">{reais(d.valor_cents)}</span>}
        {!d.na_conta && <span className="text-xs text-fraco">informativo, fora da conta</span>}
      </div>
      <p className="mt-2 text-sm text-texto">
        <strong>O que fazer:</strong> {d.o_que_fazer}
      </p>
      {d.detalhe && <p className="mt-1 text-sm text-fraco">{d.detalhe}</p>}
      {d.linhas.length > 0 && (
        <div className="mt-3">
          {d.linhas.length > ABERTA_ATE ? (
            <details>
              <summary className="cursor-pointer rounded-lg py-1 text-sm font-semibold text-marca focus-visible:outline-2 focus-visible:outline-marca">
                Ver as {d.linhas.length} linhas
              </summary>
              <div className="mt-2">{lista}</div>
            </details>
          ) : (
            lista
          )}
        </div>
      )}
    </Secao>
  );
}

function Item({ l, ano }: { l: LinhaDaDiferenca; ano: string }) {
  return (
    <li className="px-3 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium break-words text-texto">
            <Link href={`/extrato?q=${encodeURIComponent(l.id)}&periodo=tudo#${l.id}`} className="underline-offset-2 hover:underline">
              {l.descricao}
            </Link>
          </p>
          <p className="text-xs break-words text-fraco">
            <span className="numero">{dia(l.data, ano)}</span>
            {" · "}
            {l.lado === "banco" ? "no banco" : "na planilha"}
            {l.nome && <> · {l.nome}</>}
            {l.banco && l.banco !== "Mercado Pago" && <> · {l.banco}</>}
            {l.linha_da_planilha !== null && <> · linha {l.linha_da_planilha}</>}
          </p>
          {l.nota && <p className="mt-0.5 text-xs break-words text-texto">{l.nota}</p>}
        </div>
        <Dinheiro centavos={l.valor_cents} direcao={l.direcao} className="shrink-0 text-sm font-semibold" />
      </div>
    </li>
  );
}
