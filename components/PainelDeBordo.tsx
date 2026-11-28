import Link from "next/link";
import type { ReactNode } from "react";
import { Cartao, Dinheiro, Selo } from "@/components/ui";
import { mesPorExtenso } from "@/lib/caixa";
import { dia, porcento, quando, reais, reaisCompacto } from "@/lib/formato";
import { CONFERENCIA, FONTE_CURTA } from "@/lib/visao/rotulos";
import { ehDistribuicao } from "@/lib/visao/distribuicao";
import type { Grupo } from "@/lib/visao/contas";
import { seloDaLigacao, type PorArea } from "@/lib/visao/por-area";
import type { DiaDoMes, JaVendido, MesDaLiberacao, MetaDoMes, PontoDoMes } from "@/lib/visao/painel-de-bordo";
import type { LinhaDoExtrato } from "@/lib/visao/tipos";

/**
 * Os blocos da versão 2 da Agora ("painel de bordo", 18/11/2026) que não precisam de JavaScript. Os gráficos com
 * interação moram em components/graficos/.
 */

/** "outubro de 2026" → "outubro". */
export const soOMes = (mes: string) => mesPorExtenso(mes).split(" de ")[0]!;

/** Minilinha da tendência (13 meses), só de apoio: o número está escrito ao lado. */
export function Minilinha({ valores, cor }: { valores: number[]; cor: string }) {
  if (valores.length < 2) return null;
  const w = 88;
  const h = 28;
  const min = Math.min(...valores, 0);
  const max = Math.max(...valores, 1);
  const x = (i: number) => (i / (valores.length - 1)) * (w - 4) + 2;
  const y = (v: number) => h - 3 - ((v - min) / (max - min || 1)) * (h - 6);
  const pts = valores.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ult = valores.length - 1;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden className="hidden shrink-0 sm:block">
      <polyline points={pts} fill="none" stroke={cor} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(ult)} cy={y(valores[ult]!)} r="2.4" fill={cor} />
    </svg>
  );
}

/** Um dos 4 cartões do topo. O cartão inteiro leva ao Extrato com as linhas que somaram o número. */
export function CartaoDoTopo({
  rotulo,
  valor,
  tom = "neutro",
  sinal = false,
  detalhe,
  href,
  minilinha,
  marcador,
  aParte = false,
}: {
  rotulo: string;
  valor: number;
  tom?: "bom" | "ruim" | "neutro";
  /** Escreve "+" ou "−" antes do número (resultado). */
  sinal?: boolean;
  detalhe?: ReactNode;
  href: string;
  minilinha?: ReactNode;
  marcador?: ReactNode;
  /** A distribuição aos sócios: fundo e borda tracejada, à parte dos outros. */
  aParte?: boolean;
}) {
  const cor = tom === "bom" ? "text-bom" : tom === "ruim" ? "text-ruim" : "text-texto";
  return (
    <Link
      href={href}
      className={`flex min-w-0 flex-col rounded-2xl border p-3 hover:border-marca focus-visible:outline-2 focus-visible:outline-marca sm:p-4 ${
        aParte ? "border-dashed border-borda bg-superficie-2" : "border-borda bg-superficie"
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-fraco">
          {marcador}
          {rotulo}
        </span>
        {minilinha}
      </span>
      <span className={`numero mt-1.5 text-lg font-semibold whitespace-nowrap min-[400px]:text-xl sm:text-2xl ${cor}`}>
        {sinal ? (valor < 0 ? "− " : "+ ") : valor < 0 ? "− " : ""}
        {reais(Math.abs(valor))}
      </span>
      {detalhe && <span className="numero mt-1 text-xs text-fraco">{detalhe}</span>}
    </Link>
  );
}

/** Ritmo diário contra o mês passado, com seta E palavra (a cor nunca é o único sinal). */
export function TextoDoRitmo({ variacao, mesPassado }: { variacao: number | null; mesPassado: string }) {
  if (variacao === null) return <>sem o mês passado para comparar</>;
  const p = Math.round(Math.abs(variacao) * 100);
  if (p === 0) return <>o mesmo por dia que em {soOMes(mesPassado)}</>;
  return (
    <>
      <span className={variacao < 0 ? "text-ruim" : "text-bom"} aria-hidden>
        {variacao < 0 ? "▼" : "▲"}{" "}
      </span>
      {p}% {variacao < 0 ? "a menos" : "a mais"} por dia que em {soOMes(mesPassado)}
    </>
  );
}

/** Meta do mês: barra do feito, risco de onde o calendário diz que devia estar, e quanto falta por dia. */
export function CartaoDaMeta({ m, mes }: { m: MetaDoMes; mes: string }) {
  const largura = Math.min(1, m.parte) * 100;
  return (
    <Cartao>
      <h2 className="text-base font-semibold text-texto">Meta de {soOMes(mes)}</h2>
      <p className="numero mt-0.5 text-sm text-fraco">
        {reaisCompacto(m.feito)} de {reaisCompacto(m.meta)}
      </p>
      <div
        className="relative mt-3 h-3 rounded-full bg-superficie-2"
        role="img"
        aria-label={`${porcento(m.parte)} da meta; pelo calendário, o certo até hoje seria ${porcento(m.esperado)}.`}
      >
        <div className="h-3 rounded-full bg-serie-entrou" style={{ width: `${largura}%` }} />
        <div className="absolute -top-1 h-5 w-0.5 rounded bg-texto" style={{ left: `calc(${(m.esperado * 100).toFixed(2)}% - 1px)` }} />
      </div>
      <p className="numero mt-3 text-sm text-texto">
        <strong>{porcento(m.parte)}</strong> da meta. Pelo calendário, o certo até hoje seria {porcento(m.esperado)} (o risco na barra).
      </p>
      <p className="numero mt-1 text-sm text-fraco">
        {m.batida
          ? "Meta batida."
          : m.dias_restantes === 0
            ? `Falta ${reaisCompacto(m.falta)} hoje, o último dia do mês.`
            : `Para bater a meta: ${reaisCompacto(m.falta)} em ${m.dias_restantes} ${m.dias_restantes === 1 ? "dia" : "dias"}, uns ${reaisCompacto(m.por_dia)} por dia.`}
      </p>
    </Cartao>
  );
}

/** "Cai ainda em novembro" / "Cai em dezembro" / "Cai em janeiro de 2027". */
function rotuloDoMesDaLiberacao(m: MesDaLiberacao, ano: string): string {
  if (m.ainda_neste_mes) return `Cai ainda em ${soOMes(m.mes)}`;
  return `Cai em ${m.mes.slice(0, 4) === ano ? soOMes(m.mes) : mesPorExtenso(m.mes)}`;
}

/** "3 vendas, de 21/11 a 30/11" / "1 venda, 10/12". */
function vendasEDias(m: MesDaLiberacao, ano: string): string {
  const qtas = `${m.vendas} ${m.vendas === 1 ? "venda" : "vendas"}`;
  return m.de === m.ate ? `${qtas}, ${dia(m.de, ano)}` : `${qtas}, de ${dia(m.de, ano)} a ${dia(m.ate, ano)}`;
}

/** Uma linha de detalhe do cartão (o mês, ou o que não tem data), recuada debaixo do total. */
function LinhaDoDetalhe({ nome, apoio, valor }: { nome: string; apoio?: string; valor: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2 pl-3">
      <dt className="min-w-0 text-texto">
        {nome}
        {apoio && <span className="numero block text-xs text-fraco">{apoio}</span>}
      </dt>
      <dd className="numero text-texto">{reais(valor)}</dd>
    </div>
  );
}

/**
 * Já vendido, cai depois: o "a liberar" do Mercado Pago (o total oficial, do saldo) e, com o contrato 2.7.0, o detalhe
 * pelo mês em que cada venda é liberada, mais o que o hub não sabe a data.
 */
export function CartaoJaVendido({ j }: { j: JaVendido }) {
  const detalhe = j.com_data && (j.por_mes.length > 0 || j.sem_data !== null);
  return (
    <Cartao>
      <h2 className="text-base font-semibold text-texto">Já vendido, cai depois</h2>
      <p className="mt-0.5 text-sm text-fraco">Vendas que o Mercado Pago ainda vai liberar na conta.</p>
      <dl className="mt-2 divide-y divide-borda text-sm">
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <dt className="text-texto">A liberar no Mercado Pago</dt>
          <dd className="numero font-semibold text-texto">{j.a_liberar !== null ? reais(j.a_liberar) : "—"}</dd>
        </div>
        {detalhe && (
          <>
            {j.por_mes.map((m) => (
              <LinhaDoDetalhe key={m.mes} nome={rotuloDoMesDaLiberacao(m, j.ano)} apoio={vendasEDias(m, j.ano)} valor={m.valor} />
            ))}
            {j.sem_data !== null && (
              <LinhaDoDetalhe
                nome="A liberar sem data conhecida"
                apoio="venda que o hub ainda não leu (captura pausada ou leitura que ainda não passou), pagamento pendente ou dinheiro retido pelo Mercado Pago"
                valor={j.sem_data}
              />
            )}
          </>
        )}
        {j.pendentes.linhas > 0 && (
          <div className="flex items-baseline justify-between gap-3 py-2.5">
            <dt className="text-texto">
              Pagamentos pendentes do mês <span className="numero text-fraco">({j.pendentes.linhas})</span>
            </dt>
            <dd className="numero font-semibold text-texto">{reais(j.pendentes.valor)}</dd>
          </div>
        )}
      </dl>
      <p className="mt-1 text-xs text-fraco">{rodapeDoJaVendido(j)}</p>
    </Cartao>
  );
}

function rodapeDoJaVendido(j: JaVendido): string {
  const lido = `Total lido na conta do Mercado Pago ${j.lido_em ? `em ${quando(j.lido_em)}` : "na última rodada"}.`;
  if (!j.com_data) {
    if (j.a_liberar !== null) return `${lido} O dia de cada liberação chega com o contrato 2.7 (coletor v19).`;
    return j.falha
      ? "A leitura do saldo do Mercado Pago falhou nesta rodada."
      : "O retrato ainda não traz o saldo do Mercado Pago (chega com o contrato 2.4 e a chave ligada no coletor).";
  }
  const meses = "Os meses são as vendas que o hub conhece, pelo dia em que o Mercado Pago libera (venda parcelada com recebimento parcelado: o valor inteiro no mês da data informada).";
  if (!j.conferido) {
    return `${j.falha ? "A leitura do saldo do Mercado Pago falhou nesta rodada" : "O retrato não traz o saldo do Mercado Pago"}: o total não foi conferido. ${meses}`;
  }
  const aMais = j.a_mais !== null ? ` Os meses somam ${reais(j.a_mais)} a mais que o saldo: alguma data de liberação no hub está desatualizada.` : "";
  return `${lido} ${meses}${aMais}`;
}

/** Uma barra horizontal com o valor e a parte escritos. */
function BarraDaOrigem({ nome, apoio, valor, parte, cinza = false }: { nome: string; apoio?: string | null; valor: number; parte: number; cinza?: boolean }) {
  return (
    <li>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="min-w-0 text-texto">
          {nome}
          {apoio && <span className="text-xs text-fraco"> · {apoio}</span>}
        </span>
        <span className="numero font-semibold text-texto">
          {reais(valor)} <span className="text-xs font-normal text-fraco">{porcento(parte)}</span>
        </span>
      </p>
      <div className="mt-1 h-2.5 rounded-full bg-superficie-2" aria-hidden>
        <div className={`h-2.5 rounded-full ${cinza ? "bg-referencia/60" : "bg-serie-entrou"}`} style={{ width: `${Math.max(parte > 0 ? 1.5 : 0, Math.min(1, parte) * 100)}%` }} />
      </div>
    </li>
  );
}

export function OrigemPorArea({ p }: { p: PorArea }) {
  const linhas = p.linhas.filter((l) => l.socio || l.conta.pagamentos > 0);
  if (p.total.cents === 0) return <p className="text-sm text-fraco">Nenhuma entrada no mês ainda.</p>;
  return (
    <ul className="grid gap-3">
      {linhas.map((l) => (
        <BarraDaOrigem
          key={l.area}
          nome={l.area}
          apoio={[l.socio, seloDaLigacao(l.ligadas.por)].filter(Boolean).join(" · ") || null}
          valor={l.conta.cents}
          parte={l.conta.cents / p.total.cents}
          cinza={!l.socio && l.area === "Área não identificada"}
        />
      ))}
    </ul>
  );
}

export function OrigemPorTipo({ grupos }: { grupos: Grupo[] }) {
  if (grupos.length === 0) return <p className="text-sm text-fraco">Nenhuma entrada no mês ainda.</p>;
  return (
    <ul className="grid gap-3">
      {grupos.map((g) => (
        <BarraDaOrigem key={g.chave || "sem"} nome={g.nome} valor={g.total} parte={g.parte} cinza={g.sem} />
      ))}
    </ul>
  );
}

/** Últimas movimentações do banco, com o selo da distribuição e se já está lançada. */
export function UltimasMovimentacoes({ linhas, ano }: { linhas: LinhaDoExtrato[]; ano: string }) {
  if (linhas.length === 0) return <p className="text-sm text-fraco">Nenhuma movimentação ainda.</p>;
  return (
    <ul className="divide-y divide-borda">
      {linhas.map((l) => (
        <li key={l.id} className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2.5 text-sm">
          <span className="numero text-fraco">{dia(l.data_no_caixa, ano)}</span>
          <span className="min-w-0">
            <span className="block break-words text-texto">
              {l.descricao}
              {l.pessoa?.nome && ` · ${l.pessoa.nome}`}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-fraco">
              {l.banco && l.banco !== "Mercado Pago" ? l.banco : FONTE_CURTA[l.fonte] === "MP" ? "Mercado Pago" : FONTE_CURTA[l.fonte]} ·{" "}
              {l.conferencia.situacao === "nao_conferido" ? "ainda não lançado" : CONFERENCIA[l.conferencia.situacao].texto.toLowerCase()}
              {ehDistribuicao(l) && <Selo tom="bom">aos sócios</Selo>}
            </span>
          </span>
          <Dinheiro centavos={l.valor_cents} direcao={l.direcao} className="font-semibold" />
        </li>
      ))}
    </ul>
  );
}

/** Seção que abre e fecha (<details>: funciona sem JavaScript). O resumo diz o número principal. */
export function Recolhivel({ titulo, resumo, children, id }: { titulo: string; resumo?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <details id={id} className="group mt-3 scroll-mt-4 rounded-2xl border border-borda bg-superficie">
      <summary className="flex min-h-12 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-2xl px-4 py-2.5 focus-visible:outline-2 focus-visible:outline-marca [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 font-semibold text-texto">
          <span aria-hidden className="inline-block text-fraco transition-transform group-open:rotate-90">
            ›
          </span>
          {titulo}
        </span>
        {resumo && <span className="numero text-sm text-fraco">{resumo}</span>}
      </summary>
      <div className="border-t border-borda px-4 pb-4">{children}</div>
    </details>
  );
}

/** "Ver em tabela" debaixo de cada gráfico. */
export function VerEmTabela({ children }: { children: ReactNode }) {
  return (
    <details className="mt-2">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center rounded-lg px-1 text-sm font-semibold text-marca focus-visible:outline-2 focus-visible:outline-marca">
        Ver em tabela
      </summary>
      <div className="mt-1">{children}</div>
    </details>
  );
}

/** A tabela do gráfico dia a dia: só os dias que já passaram. */
export function TabelaDosDias({ dias, diaDeHoje, mes }: { dias: DiaDoMes[]; diaDeHoje: number; mes: string }) {
  return (
    <div className="max-h-80 overflow-y-auto rounded-xl border border-borda">
      <table className="numero w-full text-sm">
        <caption className="sr-only">Recebimentos de {mesPorExtenso(mes)}, dia a dia</caption>
        <thead className="sticky top-0 bg-superficie">
          <tr className="border-b border-borda text-left text-xs text-fraco">
            <th scope="col" className="px-3 py-2 font-medium">
              Dia
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Entrou no dia
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Acumulado
            </th>
          </tr>
        </thead>
        <tbody>
          {dias.slice(0, diaDeHoje).map((d) => (
            <tr key={d.dia} className="border-b border-borda last:border-0">
              <th scope="row" className="px-3 py-1.5 text-left font-normal text-texto">
                {String(d.dia).padStart(2, "0")}/{mes.slice(5, 7)}
              </th>
              <td className="px-3 py-1.5 text-right text-texto">{d.entrou > 0 ? reais(d.entrou) : "—"}</td>
              <td className="px-3 py-1.5 text-right font-semibold text-texto">{reais(d.acumulado ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Para a minilinha: os valores de uma série dos 13 meses. */
export const serie = (pontos: PontoDoMes[], k: "entrou" | "despesas" | "resultado" | "distribuicao") => pontos.map((p) => p[k]);
