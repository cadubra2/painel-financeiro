import { Chips, Cartao, Numero, Secao, Selo, Vazio } from "@/components/ui";
import { atrasoTexto, dia, quando, reais, reaisCurto } from "@/lib/formato";
import { diaNoEscritorio } from "@/lib/caixa";
import { carregarPainel } from "@/lib/painel/dados";
import { dataDoItem, restante } from "@/lib/visao/contas";
import { linkDoExtrato } from "@/lib/visao/links";
import { SO_NO_MODO_COMPLETO, soOGrupo } from "@/lib/visao/modo";
import { chipsDaJanela, janelaDoAReceber, naJanela, type Janela } from "@/lib/visao/periodo-da-tela";
import { CONFIANCA, ORIGEM_DO_RECEBIVEL, STATUS_DO_CASO } from "@/lib/visao/rotulos";
import type { ItemAReceber, Visao } from "@/lib/visao/tipos";

export const dynamic = "force-dynamic";

function diasDeAtraso(hoje: string, vencimento: string): number {
  return Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${vencimento}T12:00:00Z`)) / 86_400_000);
}

/** Vencidos primeiro (o mais antigo no topo), depois a vencer, depois sem data. */
function ordenar(xs: ItemAReceber[]): ItemAReceber[] {
  return [...xs].sort((a, b) => (a.vencimento ?? "9999").localeCompare(b.vencimento ?? "9999") || restante(b) - restante(a));
}

export default async function AReceber({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { visao: v } = await carregarPainel();
  // O grupo não sabe o que falta receber: a aba some do menu, e quem chega por link antigo lê o porquê.
  if (soOGrupo(v)) {
    return (
      <Secao titulo="A receber">
        <Vazio>{SO_NO_MODO_COMPLETO}</Vazio>
      </Secao>
    );
  }
  const j = janelaDoAReceber(v, (await searchParams).periodo);
  const naJ = v.a_receber.filter((a) => naJanela(dataDoItem(a), j));
  const registrados = ordenar(naJ.filter((a) => a.tipo_de_informacao === "registrado"));
  const deducoes = ordenar(naJ.filter((a) => a.tipo_de_informacao === "deducao"));
  const soma = (xs: ItemAReceber[]) => xs.reduce((t, a) => t + restante(a), 0);
  const vencidos = registrados.filter((a) => a.vencimento && a.vencimento < v.hoje);
  const previstasNaPlanilha = v.extrato.filter((l) => l.direcao === "entrada" && l.motivo_fora === "prevista" && naJanela(l.data_no_caixa, j));
  const titulo = j.chave === "mes" ? `A receber em ${j.nome}` : j.chave === "tudo" ? "A receber · tudo em aberto" : `A receber · ${j.nome}`;

  return (
    <>
      <Secao
        titulo={titulo}
        descricao="Informativo. O que está escrito em alguma fonte (registrado) e o que o coletor deduziu cruzando as fontes (a conferir). O mês é o do vencimento; sem vencimento, o da referência."
      >
        <Chips rotulo="Período" ativo={j.chave} itens={chipsDaJanela("/a-receber")} />
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Numero rotulo="Registrado em aberto" centavos={soma(registrados)} detalhe={`${registrados.length} ${registrados.length === 1 ? "item" : "itens"}`} />
          <Numero rotulo="Desses, vencido" centavos={soma(vencidos)} tom={vencidos.length > 0 ? "ruim" : "neutro"} detalhe={`${vencidos.length} ${vencidos.length === 1 ? "item" : "itens"}`} />
          <Numero rotulo="Deduzido (a conferir)" centavos={soma(deducoes)} detalhe={`${deducoes.length} ${deducoes.length === 1 ? "item" : "itens"}`} />
        </div>
        {j.chave === "mes" && <ForaDoMes v={v} j={j} />}
      </Secao>

      <Secao id="registrado" titulo="Registrado" descricao="Vencimento na planilha sem recebimento, ou parcela informada.">
        <ListaDeRecebiveis itens={registrados} hoje={v.hoje} vazio="Nada registrado a receber nesse período." />
      </Secao>

      <Secao id="deducao" titulo="Deduzido, a conferir" descricao="Cruzamentos do coletor: caso ganho ou contrato assinado sem entrada, parcela do Drive sem a seguinte… Pode não ser dinheiro devido.">
        <ListaDeRecebiveis itens={deducoes} hoje={v.hoje} vazio="Nenhuma dedução nesse período." />
      </Secao>

      {previstasNaPlanilha.length > 0 && (
        <Secao titulo="Entradas previstas na planilha" descricao="Linhas da planilha com data no futuro. Ficam fora da soma até o dia chegar.">
          <Cartao className="p-0">
            <ul className="divide-y divide-borda">
              {previstasNaPlanilha
                .slice()
                .sort((a, b) => a.data_no_caixa.localeCompare(b.data_no_caixa))
                .map((l) => (
                  <li key={l.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 break-words text-texto">
                      <span className="numero text-fraco">{dia(l.data_no_caixa, v.hoje.slice(0, 4))}</span> · {l.descricao}
                      {l.pessoa?.nome && <> · {l.pessoa.nome}</>}
                    </span>
                    <span className="numero shrink-0 font-semibold text-texto">{reaisCurto(l.valor_cents)}</span>
                  </li>
                ))}
            </ul>
          </Cartao>
        </Secao>
      )}

      <Contratos v={v} j={j} />
      <Parcelas v={v} j={j} />
      <Consultas v={v} j={j} />
    </>
  );
}

/** No mês, o que ficou de fora não some: uma linha com o atrasado e o adiante, cada um com o seu link. */
function ForaDoMes({ v, j }: { v: Visao; j: Janela }) {
  const antes = v.a_receber.filter((a) => dataDoItem(a) < j.de);
  const depois = v.a_receber.filter((a) => dataDoItem(a) > j.ate);
  if (antes.length === 0 && depois.length === 0) return null;
  const soma = (xs: ItemAReceber[]) => reaisCurto(xs.reduce((t, a) => t + restante(a), 0));
  return (
    <p className="mt-2 text-sm text-fraco">
      Fora de {j.nome}:{" "}
      {antes.length > 0 && (
        <a href="/a-receber?periodo=antes" className="font-semibold text-marca underline underline-offset-2">
          {soma(antes)} de meses anteriores ({antes.length})
        </a>
      )}
      {antes.length > 0 && depois.length > 0 && " · "}
      {depois.length > 0 && (
        <a href="/a-receber?periodo=depois" className="font-semibold text-marca underline underline-offset-2">
          {soma(depois)} de meses seguintes ({depois.length})
        </a>
      )}
      .
    </p>
  );
}

function ListaDeRecebiveis({ itens, hoje, vazio }: { itens: ItemAReceber[]; hoje: string; vazio: string }) {
  if (itens.length === 0) return <Vazio>{vazio}</Vazio>;
  const ano = hoje.slice(0, 4);
  return (
    <ul className="grid gap-2">
      {itens.map((a) => {
        const atraso = a.vencimento ? diasDeAtraso(hoje, a.vencimento) : null;
        const c = CONFIANCA[a.confianca] ?? { texto: a.confianca, tom: "neutro" as const };
        return (
          <li key={a.id}>
            <details className="group rounded-2xl border border-borda bg-superficie">
              <summary className="cursor-pointer list-none rounded-2xl p-3 focus-visible:outline-2 focus-visible:outline-marca [&::-webkit-details-marker]:hidden">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold break-words text-texto">{a.cliente.nome ?? "Cliente sem nome"}</p>
                    <p className="text-xs break-words text-fraco">{a.rotulo}</p>
                  </div>
                  <span className="numero shrink-0 text-sm font-semibold text-texto">
                    {a.valor_cents === null ? "sem valor" : reais(restante(a))}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {atraso !== null ? (
                    <Selo tom={atraso > 0 ? "ruim" : "neutro"}>
                      {dia(a.vencimento, ano)} · {atrasoTexto(atraso)}
                    </Selo>
                  ) : (
                    <Selo tom="neutro">sem vencimento</Selo>
                  )}
                  <Selo tom={c.tom}>{c.texto}</Selo>
                  {a.caso?.advogado && <Selo tom="neutro">{a.caso.advogado}</Selo>}
                </div>
              </summary>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-1 border-t border-borda px-3 py-3 text-xs sm:grid-cols-[auto_1fr]">
                <dt className="font-semibold text-fraco">De onde</dt>
                <dd className="text-texto">{ORIGEM_DO_RECEBIVEL[a.origem] ?? a.origem}</dd>
                {a.valor_cents !== null && (
                  <>
                    <dt className="font-semibold text-fraco">Valor</dt>
                    <dd className="numero text-texto">
                      {reais(a.valor_cents)}
                      {a.ja_recebido_cents > 0 && <> · já recebido {reais(a.ja_recebido_cents)}</>}
                    </dd>
                  </>
                )}
                {a.caso && (
                  <>
                    <dt className="font-semibold text-fraco">Caso</dt>
                    <dd className="text-texto">
                      {[a.caso.area, a.caso.advogado && `advogado ${a.caso.advogado}`, a.caso.captacao && `captação ${a.caso.captacao}`, a.caso.status && STATUS_DO_CASO[a.caso.status]]
                        .filter(Boolean)
                        .join(" · ")}
                    </dd>
                  </>
                )}
                <dt className="font-semibold text-fraco">Desde</dt>
                <dd className="text-texto">{dia(a.referencia_em, "x")}</dd>
                {a.evidencias.length > 0 && (
                  <>
                    <dt className="font-semibold text-fraco">Por quê</dt>
                    <dd className="text-texto">
                      <ul className="list-disc pl-4">
                        {a.evidencias.map((e, i) => (
                          <li key={i}>{e}</li>
                        ))}
                      </ul>
                    </dd>
                  </>
                )}
                {a.cliente.nome && (
                  <>
                    <dt className="font-semibold text-fraco">Pagamentos</dt>
                    <dd>
                      <a href={linkDoExtrato({ periodo: "tudo", cliente: a.cliente.nome })} className="font-semibold text-marca underline underline-offset-2">
                        Ver o que este cliente já pagou
                      </a>
                    </dd>
                  </>
                )}
              </dl>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function Contratos({ v, j }: { v: Visao; j: Janela }) {
  if (v.contratos === null) {
    return (
      <Secao titulo="Contratos (ZapSign)">
        <Vazio>
          {v.maior === 1
            ? "Os contratos do ZapSign chegam com o contrato 2.0 do coletor."
            : "O coletor ainda não lê o ZapSign (falta o acesso na VPS). Quando ler, os contratos aparecem aqui."}
        </Vazio>
      </Secao>
    );
  }
  const assinados = v.contratos.itens
    .filter((c) => c.situacao === "assinado" && naJanela(c.assinado_em && diaNoEscritorio(c.assinado_em), j))
    .sort((a, b) => (b.assinado_em ?? "").localeCompare(a.assinado_em ?? ""));
  const pendentes = v.contratos.itens.filter((c) => c.situacao === "pendente");
  return (
    <Secao
      id="contratos"
      titulo="Contratos (ZapSign)"
      descricao={`Assinados ${j.chave === "tudo" ? "na janela" : `(${j.nome})`}. O ZapSign não tem valor: o valor vem do caso no hub. Recebido = entradas do cliente desde a assinatura.`}
    >
      {v.contratos.situacao !== "ok" && (
        <p className="mb-2 rounded-xl bg-atencao-fundo p-3 text-sm text-atencao">
          {v.contratos.situacao === "falhou" ? "A leitura do ZapSign falhou nesta rodada; a lista pode estar velha." : "O ZapSign não está configurado no coletor."}
        </p>
      )}
      <p className="mb-2 text-sm text-fraco">
        {assinados.length} {assinados.length === 1 ? "assinado" : "assinados"} · {pendentes.length} esperando assinatura
      </p>
      {assinados.length === 0 ? (
        <Vazio>Nenhum contrato assinado nesse período.</Vazio>
      ) : (
        <Cartao className="p-0">
          <ul className="divide-y divide-borda">
            {assinados.map((c) => {
              const falta = c.valor_do_contrato_cents !== null ? Math.max(0, c.valor_do_contrato_cents - (c.recebido_desde_a_assinatura_cents ?? 0)) : null;
              return (
                <li key={c.id} className="px-4 py-3 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 font-semibold break-words text-texto">{c.cliente.nome ?? "Cliente sem nome"}</span>
                    <span className="numero shrink-0 font-semibold text-texto">
                      {c.valor_do_contrato_cents !== null ? reaisCurto(c.valor_do_contrato_cents) : "sem valor no hub"}
                    </span>
                  </div>
                  <p className="numero mt-0.5 text-xs text-fraco">
                    {c.tipo} · assinado em {quando(c.assinado_em)}
                    {c.caso?.area && <> · {c.caso.area}</>}
                    {c.caso?.advogado && <> · {c.caso.advogado}</>}
                  </p>
                  <p className="numero mt-0.5 text-xs text-texto">
                    recebido desde a assinatura {reaisCurto(c.recebido_desde_a_assinatura_cents ?? 0)}
                    {falta !== null && falta > 0 && <> · falta {reaisCurto(falta)}</>}
                    {c.ultima_entrada_em && <> · última entrada {dia(c.ultima_entrada_em, "x")}</>}
                  </p>
                </li>
              );
            })}
          </ul>
        </Cartao>
      )}
    </Secao>
  );
}

function Parcelas({ v, j }: { v: Visao; j: Janela }) {
  const itens = (v.parcelas_do_drive ?? []).filter((p) => naJanela(p.pago_em, j)).sort((a, b) => (b.pago_em ?? "").localeCompare(a.pago_em ?? ""));
  if (itens.length === 0) return null;
  return (
    <Secao titulo="Parcelas no Drive" descricao="O que o leitor do Drive entendeu dos nomes dos comprovantes (parcela N de M, pagamento parcial), pagas nesse período.">
      <Cartao className="p-0">
        <ul className="divide-y divide-borda">
          {itens.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 break-words text-texto">
                <span className="font-semibold">{p.cliente.nome ?? "Cliente sem nome"}</span>
                <span className="text-fraco">
                  {" "}
                  · {p.tipo ?? "Parcela"}
                  {p.numero !== null && p.de !== null && ` ${p.numero} de ${p.de}`}
                  {p.forma === "pagamento_parcial" && " (parcial)"}
                  {p.pago_em && ` · paga ${dia(p.pago_em, "x")}`}
                </span>
              </span>
              <span className="numero shrink-0 font-semibold text-texto">
                {p.valor_cents !== null ? reaisCurto(p.valor_cents) : "—"}
                {p.total_cents !== null && <span className="font-normal text-fraco"> de {reaisCurto(p.total_cents)}</span>}
              </span>
            </li>
          ))}
        </ul>
      </Cartao>
    </Secao>
  );
}

function Consultas({ v, j }: { v: Visao; j: Janela }) {
  const consultas = (v.consultas ?? []).filter((c) => naJanela(c.caso_criado_em && diaNoEscritorio(c.caso_criado_em), j));
  if (consultas.length === 0) return null;
  const comPagamento = consultas.filter((c) => c.pagamento);
  const sem = consultas.filter((c) => !c.pagamento);
  return (
    <Secao titulo="Consultas pagas" descricao="Casos marcados como consulta paga no hub, criados nesse período, e se o pagamento foi achado.">
      <p className="mb-2 text-sm text-fraco">
        {consultas.length} consultas · {comPagamento.length} com pagamento ligado ({reaisCurto(comPagamento.reduce((t, c) => t + (c.pagamento?.valor_cents ?? 0), 0))})
        · {sem.length} sem pagamento achado
      </p>
      {sem.length > 0 && (
        <Cartao className="p-0">
          <ul className="divide-y divide-borda">
            {sem.map((c) => (
              <li key={c.caso_id} className="px-4 py-2.5 text-sm">
                <span className="font-semibold text-texto">{c.cliente.nome ?? "Cliente sem nome"}</span>
                <span className="text-fraco">
                  {" "}
                  · {[c.area, c.advogado, c.caso_criado_em && `caso de ${dia(diaNoEscritorio(c.caso_criado_em), "x")}`].filter(Boolean).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </Cartao>
      )}
    </Secao>
  );
}
