import { Aviso, Cartao, Dinheiro, Secao, Vazio } from "@/components/ui";
import { dia, quando, reais } from "@/lib/formato";
import { BB_NAO_USADO_DESDE } from "@/lib/visao/rotulos";
import type { ContaComSaldo, SaldoDoMercadoPago, Visao } from "@/lib/visao/tipos";

/**
 * "Saldo agora" no topo do Caixa (19/10): por conta, com a hora de cada leitura.
 * - Mercado Pago DIRETO (2.4.0, `saldo_do_mercado_pago`): lido pelo coletor na hora da rodada;
 * - as contas do Pluggy (`saldos`, desde o 2.0): o banco atualiza uma vez por dia (MeuPluggy). No cartão, a fatura
 *   aberta e o limite livre.
 * O Mercado Pago direto e a conta "Mercado Pago" do Pluggy são a MESMA conta: a tela não soma os dois.
 */
export function SaldoAgora({ v }: { v: Visao }) {
  const s = v.saldos;
  const mp = v.saldo_do_mercado_pago ?? null;
  // Ensaio da VPS (20/10): a API do Mercado Pago deu HTTP 403 (o token não lê saldo). Com falha, nada de cartão nem zero:
  // só a palavra "indisponível", e o saldo da conta fica com o Pluggy.
  const mpLido = mp && !mp.falha_na_leitura && mp.disponivel_cents !== null ? { ...mp, disponivel_cents: mp.disponivel_cents } : null;
  const contaMPNoPluggy = s?.contas.some((c) => c.tipo === "conta_corrente" && /mercado\s*pago/i.test(c.nome)) ?? false;
  return (
    <Secao
      titulo="Saldo agora"
      descricao={
        s?.lido_em
          ? `Por conta, com a hora de cada leitura. O Pluggy foi conferido em ${quando(s.lido_em)} (o banco atualiza uma vez por dia).`
          : "Por conta, com a hora de cada leitura."
      }
    >
      {!s && !mpLido ? (
        <Vazio>
          {v.maior === 1
            ? "O saldo do banco chega com o contrato 2.0 do coletor. Até lá, veja as entradas e saídas abaixo."
            : "O coletor não conseguiu ler o saldo nesta rodada. Ele tenta de novo na próxima."}
        </Vazio>
      ) : (
        <>
          {s?.falha_na_leitura && (
            <div className="mb-2">
              <Aviso tom="atencao">Pluggy: {s.falha_na_leitura}</Aviso>
            </div>
          )}
          <ul className="grid gap-3 sm:grid-cols-2">
            {mpLido && (
              <li>
                <MercadoPagoDireto mp={mpLido} />
              </li>
            )}
            {s?.contas.map((c) => (
              <li key={c.id}>{c.tipo === "cartao_credito" ? <CartaoDeCredito c={c} /> : <ContaDoPluggy c={c} />}</li>
            ))}
          </ul>
          {s && s.contas.length === 0 && !s.falha_na_leitura && (
            <div className="mt-2">
              <Vazio>O Pluggy não trouxe nenhuma conta com saldo.</Vazio>
            </div>
          )}
          {mp && !mpLido && (
            <p className="mt-2 text-xs text-fraco" title={mp.falha_na_leitura ?? undefined}>
              Saldo do Mercado Pago direto: indisponível.{s?.contas.length ? " Vale o saldo do Pluggy acima." : ""}
            </p>
          )}
          {mpLido && contaMPNoPluggy && (
            <p className="mt-2 text-xs text-fraco">
              O Mercado Pago direto e o “Mercado Pago · conta (Pluggy)” são a mesma conta: o direto é da hora da rodada, o do Pluggy é de até 24 h
              atrás. Não some os dois.
            </p>
          )}
          <p className="mt-2 text-xs text-fraco">
            {v.hoje >= BB_NAO_USADO_DESDE
              ? "Asaas e cartões dos sócios não têm saldo aqui (chegam só pela planilha); o Banco do Brasil não é mais usado desde outubro."
              : "Banco do Brasil, Asaas e cartões dos sócios não têm saldo aqui (chegam só pela planilha)."}
          </p>
        </>
      )}
    </Secao>
  );
}

/** Só com a leitura boa (sem falha e com o disponível). */
function MercadoPagoDireto({ mp }: { mp: SaldoDoMercadoPago & { disponivel_cents: number } }) {
  return (
    <Cartao className="h-full">
      <p className="text-sm font-medium text-fraco">Mercado Pago · conta (direto)</p>
      <p className={`mt-1 text-2xl font-semibold ${mp.disponivel_cents < 0 ? "text-ruim" : "text-texto"}`}>
        <Dinheiro centavos={mp.disponivel_cents} />
      </p>
      <p className="numero mt-1 text-xs text-fraco">
        disponível
        {mp.a_liberar_cents !== null && mp.a_liberar_cents !== 0 && <> · a liberar {reais(mp.a_liberar_cents)}</>}
        {mp.total_cents !== null && mp.a_liberar_cents !== null && mp.a_liberar_cents !== 0 && <> · total {reais(mp.total_cents)}</>}
      </p>
      <p className="mt-1 text-xs text-fraco">Lido no Mercado Pago em {quando(mp.lido_em)}</p>
    </Cartao>
  );
}

function ContaDoPluggy({ c }: { c: ContaComSaldo }) {
  return (
    <Cartao className="h-full">
      <p className="text-sm font-medium text-fraco">{c.nome} · conta (Pluggy)</p>
      <p className={`mt-1 text-2xl font-semibold ${c.saldo_cents < 0 ? "text-ruim" : "text-texto"}`}>
        <Dinheiro centavos={c.saldo_cents} />
      </p>
      {c.investido_cents != null && c.investido_cents > 0 && (
        <p className="numero mt-1 text-xs text-fraco">dos quais {reais(c.investido_cents)} rendendo sozinho</p>
      )}
      <p className="mt-1 text-xs text-fraco">Banco atualizou em {quando(c.atualizado_pelo_banco_em)}</p>
    </Cartao>
  );
}

function CartaoDeCredito({ c }: { c: ContaComSaldo }) {
  const k = c.cartao;
  const fatura = k?.fatura_aberta_cents ?? c.saldo_cents;
  return (
    <Cartao className="h-full">
      <p className="text-sm font-medium text-fraco">{c.nome} · cartão de crédito</p>
      <div className="mt-1 grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-fraco">Fatura aberta</p>
          <p className="numero text-xl font-semibold break-words text-texto sm:text-2xl">{reais(fatura)}</p>
        </div>
        <div>
          <p className="text-xs text-fraco">Limite livre</p>
          <p className="numero text-xl font-semibold break-words text-texto sm:text-2xl">{k?.limite_disponivel_cents != null ? reais(k.limite_disponivel_cents) : "—"}</p>
        </div>
      </div>
      <p className="numero mt-1 text-xs text-fraco">
        {k?.vencimento ? <>vence {dia(k.vencimento)}</> : "sem vencimento informado"}
        {k?.limite_total_cents != null && <> · limite total {reais(k.limite_total_cents)}</>}
        {k?.pagamento_minimo_cents != null && <> · mínimo {reais(k.pagamento_minimo_cents)}</>}
      </p>
      <p className="mt-1 text-xs text-fraco">Banco atualizou em {quando(c.atualizado_pelo_banco_em)}</p>
    </Cartao>
  );
}
