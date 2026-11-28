"use client";

import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
} from "@tanstack/react-table";
import { DetalheDaLinha } from "@/components/LinhaDoExtrato";
import { Button } from "@/components/shadcn/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/shadcn/table";
import { Dinheiro, Selo } from "@/components/ui";
import { dia, reais } from "@/lib/formato";
import { nomeDaCategoria, PERIODOS, TIPO_DE_ENTRADA, type ChaveDoPeriodo, type FiltrosDoExtrato } from "@/lib/visao/contas";
import { ehDistribuicao } from "@/lib/visao/distribuicao";
import { buscaDoExtrato, filtrarLinhas, totaisDaTabela } from "@/lib/visao/extrato-tabela";
import { CONFIANCA_DO_GRUPO, LIDO_POR, selosDoGrupo } from "@/lib/visao/modo";
import { CONFERENCIA, FONTE, FONTE_CURTA } from "@/lib/visao/rotulos";
import type { ConfiancaDoGrupo, FonteDaLinha, LidoPor, LinhaDoExtrato, SituacaoDaConferencia } from "@/lib/visao/tipos";

/**
 * O Extrato em tabela (TanStack Table, 18/11/2026). Chegam as linhas do PERÍODO; busca, filtros, ordem e páginas correm
 * aqui, com a regra de sempre (filtrarLinhas). O endereço acompanha os filtros (history.replaceState), para os links e
 * para mandar a alguém. No celular, cada linha vira um cartão. Tocar na descrição abre tudo o que se sabe da linha.
 */

const CHIPS: ChaveDoPeriodo[] = ["hoje", "7d", "mes", "mes-passado", "3m", "12m", "tudo"];
const CURTO: Record<ChaveDoPeriodo, string> = {
  hoje: "Hoje",
  "7d": "7 dias",
  mes: "Este mês",
  "mes-passado": "Mês passado",
  "3m": "3 meses",
  "12m": "12 meses",
  tudo: "Tudo",
};
const CONFERENCIAS: { valor: SituacaoDaConferencia; texto: string }[] = [
  { valor: "conferido", texto: "Conferido" },
  { valor: "nao_conferido", texto: "Falta lançar (não conferido)" },
  { valor: "aguardando", texto: "Aguardando a linha ALFA do mês" },
  { valor: "descartado", texto: "Descartado no hub" },
];
const TAMANHOS = [15, 50, 100];

const situacao = (l: LinhaDoExtrato) => (l.conferencia.situacao === "nao_conferido" ? "falta lançar" : CONFERENCIA[l.conferencia.situacao].texto.toLowerCase());
const fonteCurta = (l: LinhaDoExtrato) => (l.fonte === "mercado_pago" ? "Mercado Pago" : FONTE_CURTA[l.fonte]);

export interface DadosDaTabela {
  linhas: LinhaDoExtrato[];
  /** Linhas citadas como par ou dobra, para descrever sem sair da tela. */
  vizinhas: Record<string, LinhaDoExtrato>;
  filtros: FiltrosDoExtrato;
  /** Rótulo do período (o título da tela). */
  periodo: string;
  ano: string;
  grupo: boolean;
  fontes: FonteDaLinha[];
  categorias: string[];
  advogados: string[];
  areas: string[];
  temGrupo: boolean;
}

export function TabelaDoExtrato({ d, cabecalho }: { d: DadosDaTabela; cabecalho: ReactNode }) {
  const [f, setF] = useState<FiltrosDoExtrato>(d.filtros);
  const [sorting, setSorting] = useState<SortingState>([{ id: "dia", desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 15 });
  // O link de uma linha (?q=<código>) já chega com ela aberta.
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set(d.linhas.filter((l) => l.id === d.filtros.q).map((l) => l.id)));
  const vizinhas = useMemo(() => new Map([...d.linhas, ...Object.values(d.vizinhas)].map((l) => [l.id, l] as const)), [d.linhas, d.vizinhas]);

  const filtradas = useMemo(() => filtrarLinhas(d.linhas, f), [d.linhas, f]);
  const t = useMemo(() => totaisDaTabela(filtradas), [filtradas]);

  // O endereço diz os filtros (sem recarregar a tela).
  useEffect(() => {
    const novo = `/extrato${buscaDoExtrato(f)}${window.location.hash}`;
    if (novo !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", novo);
  }, [f]);

  const mudar = (x: Partial<FiltrosDoExtrato>) => {
    setF((a) => ({ ...a, ...x }));
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  };

  const colunas = useMemo<ColumnDef<LinhaDoExtrato>[]>(
    () => [
      {
        id: "dia",
        header: "Dia",
        accessorFn: (l) => `${l.data_no_caixa}|${l.ocorrido_em ?? ""}`,
        sortingFn: (a, b, id) => String(a.getValue(id)).localeCompare(String(b.getValue(id))),
        enableSorting: true,
      },
      { id: "descricao", header: "Descrição", accessorFn: (l) => l.descricao, enableSorting: false },
      { id: "fonte", header: "Fonte", accessorFn: (l) => fonteCurta(l), enableSorting: false },
      { id: "categoria", header: "Categoria", accessorFn: (l) => nomeDaCategoria(l) ?? "", enableSorting: false },
      { id: "valor", header: "Valor", accessorFn: (l) => l.valor_cents, sortingFn: "basic", enableSorting: true },
    ],
    [],
  );

  // O TanStack Table devolve funções que o React Compiler não memoriza: ele pula este componente (é o esperado).
  // eslint-disable-next-line react-hooks/incompatible-library
  const tabela = useReactTable({
    data: filtradas,
    columns: colunas,
    state: { sorting, pagination },
    onSortingChange: (s) => {
      setSorting(s);
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    },
    onPaginationChange: setPagination,
    getRowId: (l) => l.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
  });

  const total = filtradas.length;
  const ini = pagination.pageIndex * pagination.pageSize;
  const ligados = [f.fonte, f.direcao, f.conferencia, f.soma, f.distribuicao, f.categoria, f.cliente, f.advogado, f.area, f.dobra, f.confianca, f.lido_por, f.q].filter(Boolean).length;
  const maisLigados = [f.categoria, f.cliente, f.advogado, f.area, f.dobra, f.confianca, f.lido_por].filter(Boolean).length;
  const depois = t.resultado - t.distribuicao;

  const ordenar = (id: "dia" | "valor") => {
    const atual = sorting[0];
    setSorting([{ id, desc: atual?.id === id ? !atual.desc : true }]);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  };
  const seta = (id: string) => {
    const s = sorting[0];
    return s?.id === id ? (s.desc ? "↓" : "↑") : "↕";
  };
  const ordemAria = (id: string) => {
    const s = sorting[0];
    return s?.id === id ? (s.desc ? ("descending" as const) : ("ascending" as const)) : ("none" as const);
  };

  return (
    <>
      {cabecalho}
      <div role="search" aria-label="Buscar e filtrar o extrato" className="mt-3 grid gap-3 rounded-2xl border border-borda bg-superficie p-3 sm:p-4">
        <div>
          <label className="sr-only" htmlFor="q">
            Buscar
          </label>
          <input
            id="q"
            type="search"
            value={f.q}
            onChange={(e) => mudar({ q: e.target.value })}
            placeholder="Buscar descrição, cliente, categoria ou valor (ex.: 1.850)"
            className="min-h-11 w-full min-w-0 rounded-xl border border-borda bg-superficie px-3 text-base text-texto placeholder:text-fraco"
          />
        </div>

        <nav aria-label="Período" className="flex flex-wrap gap-2">
          {f.periodo === "livre" && (
            <span aria-current="page" className="flex min-h-11 items-center rounded-full bg-marca px-3 text-sm font-semibold text-marca-texto">
              De {dia(f.de, "x")} a {dia(f.ate, "x")}
            </span>
          )}
          {CHIPS.map((k) => {
            const ativo = f.periodo === k;
            return (
              <Link
                key={k}
                href={`/extrato${buscaDoExtrato({ ...f, periodo: k })}`}
                aria-current={ativo ? "page" : undefined}
                title={PERIODOS[k]}
                className={`flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-marca ${
                  ativo ? "bg-marca text-marca-texto" : "bg-superficie-2 text-fraco hover:text-texto"
                }`}
              >
                {CURTO[k]}
              </Link>
            );
          })}
        </nav>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          <Escolha id="f-direcao" rotulo="Entrada ou saída" valor={f.direcao} mudar={(x) => mudar({ direcao: x as FiltrosDoExtrato["direcao"] })}>
            <option value="">Entradas e saídas</option>
            <option value="entrada">Só entradas</option>
            <option value="saida">Só saídas</option>
          </Escolha>
          <Escolha id="f-fonte" rotulo="Fonte" valor={f.fonte} mudar={(x) => mudar({ fonte: x as FiltrosDoExtrato["fonte"] })}>
            <option value="">Todas</option>
            {d.fontes.map((k) => (
              <option key={k} value={k}>
                {FONTE[k]}
              </option>
            ))}
          </Escolha>
          <Escolha id="f-conferencia" rotulo="Conferência" valor={f.conferencia} mudar={(x) => mudar({ conferencia: x as FiltrosDoExtrato["conferencia"] })}>
            <option value="">Qualquer</option>
            {CONFERENCIAS.map((c) => (
              <option key={c.valor} value={c.valor}>
                {c.texto}
              </option>
            ))}
          </Escolha>
          <Escolha id="f-soma" rotulo="Soma" valor={f.soma} mudar={(x) => mudar({ soma: x as FiltrosDoExtrato["soma"] })}>
            <option value="">Dentro e fora</option>
            <option value="na_soma">Só o que soma</option>
            <option value="fora">Só o que fica fora</option>
          </Escolha>
          <Escolha
            id="f-distribuicao"
            rotulo="Distribuição aos sócios"
            valor={f.distribuicao}
            mudar={(x) => mudar({ distribuicao: x as FiltrosDoExtrato["distribuicao"] })}
            className="col-span-2 sm:col-span-1"
          >
            <option value="">Com e sem</option>
            <option value="sem">Sem (o que soma o Saiu)</option>
            <option value="so">Só a distribuição</option>
          </Escolha>
        </div>

        <details className="rounded-xl border border-borda" open={maisLigados > 0}>
          <summary className="flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-sm font-semibold text-texto focus-visible:outline-2 focus-visible:outline-marca">
            Mais filtros{maisLigados > 0 && ` (${maisLigados} ligados)`}
          </summary>
          <div className="grid grid-cols-1 gap-2 border-t border-borda p-3 sm:grid-cols-2 lg:grid-cols-4">
            <Escolha id="f-categoria" rotulo="Categoria" valor={f.categoria} mudar={(x) => mudar({ categoria: x })}>
              <option value="">Todas</option>
              <optgroup label="Tipo de entrada">
                {Object.entries(TIPO_DE_ENTRADA).map(([k, txt]) => (
                  <option key={k} value={k}>
                    {txt}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Conta da planilha">
                {d.categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </optgroup>
            </Escolha>
            <div className="grid min-w-0 gap-1">
              <label htmlFor="f-cliente" className="text-xs font-semibold text-fraco">
                Cliente ou fornecedor
              </label>
              <input
                id="f-cliente"
                value={f.cliente}
                onChange={(e) => mudar({ cliente: e.target.value })}
                placeholder="Nome ou parte dele"
                className="min-h-11 w-full min-w-0 rounded-xl border border-borda bg-superficie px-3 text-base text-texto placeholder:text-fraco"
              />
            </div>
            <Escolha id="f-advogado" rotulo="Advogado" valor={f.advogado} mudar={(x) => mudar({ advogado: x })}>
              <option value="">Todos</option>
              {d.advogados.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Escolha>
            <Escolha id="f-area" rotulo="Área" valor={f.area} mudar={(x) => mudar({ area: x })}>
              <option value="">Todas</option>
              {d.areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </Escolha>
            {d.temGrupo && (
              <>
                <Escolha id="f-confianca" rotulo="Confiança (grupo)" valor={f.confianca} mudar={(x) => mudar({ confianca: x as ConfiancaDoGrupo | "" })}>
                  <option value="">Qualquer</option>
                  {(Object.keys(CONFIANCA_DO_GRUPO) as ConfiancaDoGrupo[]).map((k) => (
                    <option key={k} value={k}>
                      {CONFIANCA_DO_GRUPO[k].texto}
                    </option>
                  ))}
                </Escolha>
                <Escolha id="f-lido" rotulo="Como foi lido (grupo)" valor={f.lido_por} mudar={(x) => mudar({ lido_por: x as LidoPor | "" })}>
                  <option value="">Texto ou IA</option>
                  {(Object.keys(LIDO_POR) as LidoPor[]).map((k) => (
                    <option key={k} value={k}>
                      {LIDO_POR[k]}
                    </option>
                  ))}
                </Escolha>
              </>
            )}
            <label className="flex min-h-11 items-center gap-2 text-sm text-texto sm:col-span-2">
              <input type="checkbox" checked={f.dobra} onChange={(e) => mudar({ dobra: e.target.checked })} className="size-5 accent-[var(--marca)]" />
              Só as possíveis dobras (o mesmo dinheiro contado duas vezes)
            </label>
          </div>
        </details>

        {ligados > 0 && (
          <div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                mudar({ q: "", fonte: "", direcao: "", conferencia: "", soma: "", distribuicao: "", categoria: "", cliente: "", advogado: "", area: "", dobra: false, confianca: "", lido_por: "" })
              }
            >
              Limpar os filtros ({ligados})
            </Button>
          </div>
        )}
      </div>

      <section aria-label="Totais do filtro" className="mt-3 rounded-2xl border border-borda bg-superficie p-3 sm:p-4" aria-live="polite">
        <p className="text-sm text-fraco">
          {d.periodo} · <span className="numero">{total}</span> {total === 1 ? "linha" : "linhas"}
          {ligados > 0 && " com estes filtros"}
        </p>
        <dl className="numero mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <div>
            <dt className="text-xs text-fraco">Entrou</dt>
            <dd className="text-lg font-semibold text-bom">{reais(t.entradas)}</dd>
          </div>
          <div>
            <dt className="text-xs text-fraco">Saiu (despesas)</dt>
            <dd className="text-lg font-semibold text-texto">{reais(t.saidas)}</dd>
          </div>
          <div>
            <dt className="text-xs text-fraco">Resultado</dt>
            <dd className={`text-lg font-semibold ${t.resultado >= 0 ? "text-bom" : "text-ruim"}`}>
              {t.resultado < 0 ? "− " : "+ "}
              {reais(Math.abs(t.resultado))}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-fraco">
              <span aria-hidden className="listrado inline-block size-2.5 rounded-sm" />
              Aos sócios (à parte)
            </dt>
            <dd className="text-lg font-semibold text-texto">{reais(t.distribuicao)}</dd>
          </div>
        </dl>
        {t.distribuicao > 0 && (
          <p className="mt-2 text-xs text-fraco">
            “Aos sócios” = distribuição de lucro: não entra no Saiu nem no resultado. Depois dela, o caixa fica em{" "}
            <span className="numero">
              {depois < 0 ? "− " : ""}
              {reais(Math.abs(depois))}
            </span>
            .
          </p>
        )}
        {t.fora.linhas > 0 && (
          <p className="mt-1 text-xs text-fraco">
            Contam só as linhas na soma. <span className="numero">{t.fora.linhas}</span> {t.fora.linhas === 1 ? "linha fica" : "linhas ficam"} fora (
            {reais(t.fora.valor)}){d.grupo ? ": descartadas na conferência." : ": espelhos da planilha, previstas, fatura do cartão…"} Riscadas na lista.
          </p>
        )}
      </section>

      <div className="mt-3 rounded-2xl border border-borda bg-superficie px-2 py-1 sm:px-3">
        <Table className="tabela-extrato numero">
          <caption className="sr-only">
            Transações · {d.periodo}. Toque na descrição para ver tudo o que se sabe da linha.
          </caption>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead aria-sort={ordemAria("dia")}>
                <button type="button" onClick={() => ordenar("dia")} className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded px-1 focus-visible:outline-2 focus-visible:outline-marca">
                  Dia <span aria-hidden>{seta("dia")}</span>
                </button>
              </TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead>Fonte</TableHead>
              <TableHead>Categoria</TableHead>
              <TableHead className="text-right" aria-sort={ordemAria("valor")}>
                <button type="button" onClick={() => ordenar("valor")} className="inline-flex min-h-11 min-w-11 items-center gap-1 rounded px-1 focus-visible:outline-2 focus-visible:outline-marca">
                  Valor <span aria-hidden>{seta("valor")}</span>
                </button>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tabela.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-fraco">
                  Nenhuma transação com esses filtros.
                </TableCell>
              </TableRow>
            ) : (
              tabela.getRowModel().rows.map((r) => {
                const l = r.original;
                const aberta = abertas.has(l.id);
                const fora = !l.na_soma;
                const categoria = nomeDaCategoria(l);
                return (
                  <Fragment key={r.id}>
                    <TableRow id={l.id} data-fora={fora || undefined} className={`linha scroll-mt-4 ${l.na_soma && l.possivel_dobra_com.length > 0 ? "bg-atencao-fundo/40" : ""}`}>
                      <TableCell className="c-dia whitespace-nowrap text-fraco">{dia(l.data_no_caixa, d.ano)}</TableCell>
                      <TableCell className="c-desc min-w-0">
                        <button
                          type="button"
                          aria-expanded={aberta}
                          aria-controls={`det-${l.id}`}
                          onClick={() =>
                            setAbertas((a) => {
                              const n = new Set(a);
                              if (n.has(l.id)) n.delete(l.id);
                              else n.add(l.id);
                              return n;
                            })
                          }
                          className="block min-h-11 w-full text-left focus-visible:outline-2 focus-visible:outline-marca"
                        >
                          <span className={`block font-semibold break-words text-texto ${fora ? "text-fraco line-through decoration-1" : ""}`}>
                            {l.descricao}
                            {l.pessoa?.nome && <span className="font-normal"> · {l.pessoa.nome}</span>}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-fraco">
                            <span>{fora ? "fora da soma" : situacao(l)}</span>
                            {l.na_soma && l.possivel_dobra_com.length > 0 && <Selo tom="atencao">possível dobra</Selo>}
                            {l.situacao === "pendente" && <Selo tom="info">pendente no banco</Selo>}
                            {ehDistribuicao(l) && <Selo tom="bom">aos sócios</Selo>}
                            {l.agregada && <Selo tom="info">soma do mês</Selo>}
                            {l.grupo &&
                              selosDoGrupo(l.grupo).map((s) => (
                                <Selo key={s.texto} tom={s.tom} titulo={s.titulo}>
                                  {s.texto}
                                </Selo>
                              ))}
                            <span className="sr-only">{aberta ? "(aberta)" : "(toque para abrir)"}</span>
                          </span>
                        </button>
                      </TableCell>
                      <TableCell className="c-fonte text-texto">
                        {fonteCurta(l)}
                        {categoria && <span className="so-celular"> · {categoria}</span>}
                      </TableCell>
                      <TableCell className="c-cat text-texto">{categoria ?? <span className="text-fraco">—</span>}</TableCell>
                      <TableCell className="c-valor text-right whitespace-nowrap">
                        <Dinheiro centavos={l.valor_cents} direcao={l.direcao} apagado={fora} className="font-semibold" />
                      </TableCell>
                    </TableRow>
                    {aberta && (
                      <TableRow id={`det-${l.id}`} className="detalhe hover:bg-transparent">
                        <TableCell colSpan={5} className="bg-superficie-2/60 p-0">
                          <DetalheDaLinha l={l} ano={d.ano} vizinhas={vizinhas} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })
            )}
          </TableBody>
        </Table>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borda px-1 py-2 text-sm text-fraco">
          <span className="numero" aria-live="polite">
            {total > 0 ? `${ini + 1}–${Math.min(ini + pagination.pageSize, total)} de ${total} linhas` : "0 linhas"}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5">
              <span>Por página</span>
              <select
                value={pagination.pageSize}
                onChange={(e) => setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })}
                className="min-h-11 rounded-xl border border-borda bg-superficie px-2 text-texto"
              >
                {TAMANHOS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="outline" size="sm" onClick={() => tabela.previousPage()} disabled={!tabela.getCanPreviousPage()}>
              ← Anteriores
            </Button>
            <Button variant="outline" size="sm" onClick={() => tabela.nextPage()} disabled={!tabela.getCanNextPage()}>
              Próximas →
            </Button>
          </span>
        </div>
      </div>
    </>
  );
}

function Escolha({
  id,
  rotulo,
  valor,
  mudar,
  children,
  className = "",
}: {
  id: string;
  rotulo: string;
  valor: string;
  mudar: (x: string) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`grid min-w-0 gap-1 ${className}`}>
      <label htmlFor={id} className="text-xs font-semibold text-fraco">
        {rotulo}
      </label>
      <select
        id={id}
        value={valor}
        onChange={(e) => mudar(e.target.value)}
        className="min-h-11 w-full min-w-0 rounded-xl border border-borda bg-superficie px-2 text-[15px] text-texto"
      >
        {children}
      </select>
    </div>
  );
}
