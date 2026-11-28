import Link from "next/link";
import { ResumoBancoXPlanilha } from "@/components/BancoXPlanilha";
import { Alternar } from "@/components/graficos/Alternar";
import { GraficoDoMes } from "@/components/graficos/GraficoDoMes";
import { GraficoDosMeses } from "@/components/graficos/GraficoDosMeses";
import { LancadoXNaoLancado } from "@/components/LancadoXNaoLancado";
import {
  CartaoDaMeta,
  CartaoDoTopo,
  CartaoJaVendido,
  Minilinha,
  OrigemPorArea,
  OrigemPorTipo,
  Recolhivel,
  serie,
  soOMes,
  TabelaDosDias,
  TextoDoRitmo,
  UltimasMovimentacoes,
  VerEmTabela,
} from "@/components/PainelDeBordo";
import { AvisoDoAtribuido, TabelaPorArea } from "@/components/PorArea";
import { SaldoAgora } from "@/components/SaldoAgora";
import { TaxaDoMercadoPago } from "@/components/TaxaDoMercadoPago";
import { Aviso, Cartao, Numero, Secao, Selo, Vazio } from "@/components/ui";
import { diaNoEscritorio, mesPorExtenso } from "@/lib/caixa";
import { dia, quando, reais, reaisCompacto, reaisCurto } from "@/lib/formato";
import { carregarPainel } from "@/lib/painel/dados";
import { metaDaVercel } from "@/lib/painel/meta";
import {
  calcularAgora,
  distribuicaoDoPeriodo,
  entradasDoPeriodo,
  fimDoMes,
  mesAMes,
  temAtribuicao,
  type Agora,
  type Totais,
} from "@/lib/visao/contas";
import { bancoXPlanilha } from "@/lib/visao/diferencas";
import { linkDoExtrato } from "@/lib/visao/links";
import { LEITURA_IA, soOGrupo } from "@/lib/visao/modo";
import { lancadoXNaoLancado } from "@/lib/visao/nao-lancado";
import {
  deOndeVeioPorTipo,
  jaVendido,
  mesCurto,
  metaDoMes,
  recebimentosDoMes,
  ritmoContraMesPassado,
  serieDosMeses,
  ultimasMovimentacoes,
} from "@/lib/visao/painel-de-bordo";
import { porArea } from "@/lib/visao/por-area";
import { avisoDoBB, SITUACAO_DA_FONTE } from "@/lib/visao/rotulos";
import type { Visao } from "@/lib/visao/tipos";

export const dynamic = "force-dynamic";

/** As fontes de dinheiro, na ordem em que o sócio pergunta por elas. */
const FONTES_DO_DINHEIRO = [
  "mercado_pago",
  "pluggy_conta",
  "pluggy_cartao",
  "pluggy_saldos",
  "planilha_entradas",
  "planilha_saidas",
  "planilha_obra",
  "lancamentos_hub",
  "grupo_whatsapp",
  "zapsign",
  "drive_financeiro",
  "casos_hub",
];

export default async function TelaAgora() {
  const { visao: v } = await carregarPainel();
  const a = calcularAgora(v);
  const meses = mesAMes(v);
  const diaDoMes = Number(v.hoje.slice(8, 10));
  const mes = v.hoje.slice(0, 7);
  const ano = v.hoje.slice(0, 4);
  const extenso = mesPorExtenso(mes);
  const Extenso = extenso.charAt(0).toUpperCase() + extenso.slice(1);
  const grupo = soOGrupo(v);
  // No modo "só o grupo" não há banco nem planilha para separar.
  const bxp = grupo ? null : bancoXPlanilha(v);
  const nxl = bxp ? lancadoXNaoLancado(v, bxp) : null;
  // A coluna "Aos sócios" só aparece quando algum mês da janela teve distribuição.
  const comSocios = meses.some((m) => m.totais.distribuicao > 0);

  // Versão 2 da Agora ("painel de bordo", escolhida em 18/11/2026). As somas são as de sempre.
  const pontos = serieDosMeses(v);
  const ritmo = ritmoContraMesPassado(v);
  const receb = recebimentosDoMes(v);
  const meta = metaDoMes(v, metaDaVercel(mes));
  const vendido = grupo ? null : jaVendido(v);
  const area = porArea(entradasDoPeriodo(v, { de: `${mes}-01`, ate: v.hoje }));
  const tipo = deOndeVeioPorTipo(v);
  const ultimas = ultimasMovimentacoes(v, 6);
  const dist = a.distribuicao_do_mes;
  const depoisDaDistribuicao = a.mes.resultado - a.mes.distribuicao;
  const diasDaDistribuicao = [...new Set(distribuicaoDoPeriodo(v, a.mes.periodo).map((l) => dia(l.data_no_caixa, ano)))];
  const ladoDireito = !!meta || !!vendido;

  return (
    <>
      {v.maior === 1 && (
        <div className="mt-4">
          <Aviso tom="atencao">
            <strong>O coletor ainda manda o contrato {v.versao}.</strong> Nele, desde {dia(v.parametros.inicio_do_financeiro, "x")} a
            soma usa só o extrato do Mercado Pago: Banco do Brasil, Asaas e cartões dos sócios aparecem no Extrato, mas fora da soma,
            e o saldo do banco não vem. Com o contrato 2.0 isso se resolve sozinho.
          </Aviso>
        </div>
      )}

      {grupo && <OGrupoAgora v={v} />}

      <section className="mt-5" aria-labelledby="titulo-do-mes">
        <h2 id="titulo-do-mes" className="text-lg font-semibold text-texto">
          {Extenso} (até dia {diaDoMes})
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <CartaoDoTopo
            rotulo="Entrou"
            valor={a.mes.entradas}
            tom="bom"
            href={linkDoExtrato({ periodo: "mes", direcao: "entrada", soma: "na_soma" })}
            minilinha={<Minilinha valores={serie(pontos, "entrou")} cor="var(--serie-entrou)" />}
            detalhe={<TextoDoRitmo variacao={ritmo.variacao} mesPassado={ritmo.mes_passado} />}
          />
          <CartaoDoTopo
            rotulo="Despesas"
            valor={a.mes.saidas}
            href={linkDoExtrato({ periodo: "mes", direcao: "saida", soma: "na_soma", distribuicao: "sem" })}
            minilinha={<Minilinha valores={serie(pontos, "despesas")} cor="var(--serie-despesas)" />}
            detalhe={[a.obra_do_mes > 0 && `dos quais ${reaisCurto(a.obra_do_mes)} da obra`, "sem a distribuição aos sócios"].filter(Boolean).join(" · ")}
          />
          <CartaoDoTopo
            rotulo="Resultado"
            valor={a.mes.resultado}
            sinal
            tom={a.mes.resultado >= 0 ? "bom" : "ruim"}
            href={linkDoExtrato({ periodo: "mes", soma: "na_soma", distribuicao: "sem" })}
            minilinha={<Minilinha valores={serie(pontos, "resultado")} cor="var(--texto)" />}
            detalhe="entrou − despesas"
          />
          {/* Pedido da gestão (18/11/2026): a divisão de lucro não é despesa. Fica à parte, com o caixa depois dela. */}
          <CartaoDoTopo
            rotulo="Aos sócios"
            valor={a.mes.distribuicao}
            aParte
            marcador={<span aria-hidden className="listrado inline-block size-2.5 rounded-sm" />}
            href={linkDoExtrato({ periodo: "mes", soma: "na_soma", distribuicao: "so" })}
            detalhe={
              dist.linhas > 0 ? (
                <>
                  {dist.linhas} {dist.linhas === 1 ? "pagamento" : "pagamentos"} ({diasDaDistribuicao.join(", ")}) · à parte, fora das despesas
                  <span className="mt-0.5 block text-texto">
                    No caixa depois dela:{" "}
                    <strong className={`whitespace-nowrap ${depoisDaDistribuicao >= 0 ? "text-bom" : "text-ruim"}`}>
                      {depoisDaDistribuicao < 0 ? "− " : "+ "}
                      {reaisCurto(Math.abs(depoisDaDistribuicao))}
                    </strong>
                  </span>
                </>
              ) : (
                `nenhuma distribuição em ${soOMes(mes)}`
              )
            }
          />
        </div>

        <p className="numero mt-3 text-sm text-fraco">
          Hoje ({dia(v.hoje)}){grupo ? ", no grupo" : ""}:{" "}
          <Link href={linkDoExtrato({ periodo: "hoje", direcao: "entrada" })} className="font-semibold text-bom underline-offset-2 hover:underline">
            entrou {reais(a.hoje.entradas)}
          </Link>{" "}
          ·{" "}
          <Link href={linkDoExtrato({ periodo: "hoje", direcao: "saida" })} className="font-semibold text-texto underline-offset-2 hover:underline">
            saiu {reais(a.hoje.saidas)}
          </Link>
          {a.hoje.distribuicao > 0 && <> · aos sócios {reais(a.hoje.distribuicao)}</>}
        </p>
        {avisoDoBB(a.mes.periodo.de) && <p className="mt-1 text-xs text-fraco">{avisoDoBB(a.mes.periodo.de)}</p>}
        <AvisosDoMes a={a} grupo={grupo} />
      </section>

      <div className={`mt-3 grid gap-3 ${ladoDireito ? "lg:grid-cols-3" : ""}`}>
        <Cartao className={`min-w-0 ${ladoDireito ? "lg:col-span-2" : ""}`}>
          <GraficoDosMeses
            pontos={pontos}
            ateHoje={dia(v.hoje)}
            tabela={
              <VerEmTabela>
                <p className="mb-2 text-xs text-fraco">
                  {grupo
                    ? `Só o que foi postado no grupo. O grupo tem dados desde ${dia(v.parametros.janela_de, "x")}: o primeiro mês é parcial. O mês atual vai até hoje.`
                    : `Pela regra da soma: banco e planilha sem contar duas vezes. O mês atual vai até hoje. “BI” = entrou / saiu na aba BD_Painel_BI da planilha, para comparar.${comSocios ? " “Aos sócios” = distribuição de lucro, fora do Saiu e do resultado." : ""}`}
                </p>
                <Tabela legenda="Entradas, saídas e resultado de cada mês" socios={comSocios}>
                  {meses.map((m) => (
                    <LinhaDaTabela
                      key={m.mes}
                      rotulo={m.rotulo}
                      href={linkDoExtrato({ de: `${m.mes}-01`, ate: fimDoMes(m.mes), soma: "na_soma" })}
                      t={m.totais}
                      socios={comSocios}
                      nota={m.bi ? `BI ${reaisCurto(m.bi.entradas)} / ${reaisCurto(m.bi.despesas)}` : undefined}
                    />
                  ))}
                </Tabela>
              </VerEmTabela>
            }
          />
        </Cartao>
        {ladoDireito && (
          <div className="grid min-w-0 content-start gap-3">
            {meta && <CartaoDaMeta m={meta} mes={mes} />}
            {vendido && <CartaoJaVendido j={vendido} />}
          </div>
        )}
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Cartao className="min-w-0">
          <h2 className="text-base font-semibold text-texto">Recebimentos de {soOMes(mes)}, dia a dia</h2>
          <p className="numero mt-0.5 text-sm text-texto">
            {receb.projecao !== null ? (
              <>
                No ritmo de hoje, fecha perto de <strong>{reaisCompacto(receb.projecao)}</strong>.
              </>
            ) : (
              <>Até hoje: {reaisCompacto(receb.total)}. O ritmo aparece a partir do dia 3.</>
            )}
          </p>
          <GraficoDoMes
            dias={receb.dias}
            diaDeHoje={receb.dia_de_hoje}
            meta={meta?.meta ?? null}
            projecao={receb.projecao}
            tabela={
              <VerEmTabela>
                <TabelaDosDias dias={receb.dias} diaDeHoje={receb.dia_de_hoje} mes={mes} />
              </VerEmTabela>
            }
          />
        </Cartao>
        <Cartao className="min-w-0">
          <Alternar
            titulo={<h2 className="text-base font-semibold text-texto">De onde veio o dinheiro</h2>}
            rotulo="Agrupar por"
            opcoes={[
              {
                chave: "area",
                texto: `Área (${mesCurto(mes, ano)}.)`,
                conteudo: (
                  <>
                    <OrigemPorArea p={area} />
                    <p className="mt-3 text-xs text-fraco">
                      Pelo sócio responsável: Diego = Imobiliário, Marcos = Administrativo, Tiago = Educacional.{" "}
                      <Link href="/entradas#faturamento-area" className="inline-flex min-h-11 items-center font-semibold text-marca underline-offset-2 hover:underline">
                        Ver a régua e o mês a mês →
                      </Link>
                    </p>
                  </>
                ),
              },
              {
                chave: "tipo",
                texto: `Tipo (${mesCurto(tipo.mes, ano)}.)`,
                conteudo: (
                  <>
                    <OrigemPorTipo grupos={tipo.grupos} />
                    <p className="mt-3 text-xs text-fraco">
                      O tipo vem da planilha.{" "}
                      {tipo.trocou_de_mes
                        ? `Em ${soOMes(mes)} a planilha ainda não lançou a maior parte das entradas: aqui está ${tipo.nome_do_mes}.`
                        : "“Sem tipo” = ainda não lançado na planilha."}
                    </p>
                  </>
                ),
              },
            ]}
          />
        </Cartao>
      </div>

      <Cartao className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-texto">Últimas movimentações</h2>
          <Link
            href="/extrato"
            className="flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold text-marca underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-marca"
          >
            Ver o extrato →
          </Link>
        </div>
        <UltimasMovimentacoes linhas={ultimas} ano={ano} />
      </Cartao>

      {!grupo && <SaldoAgora v={v} />}

      {/* Tudo o que a Agora tinha antes continua aqui, a um toque (nada some). */}
      <Secao titulo="Mais do mês" descricao="Toque num item para abrir.">
        {nxl && (
          <Recolhivel
            titulo="Lançado × falta lançar"
            resumo={nxl.faltam.length > 0 ? `${nxl.faltam.length} ${nxl.faltam.length === 1 ? "linha falta" : "linhas faltam"} lançar` : "tudo lançado"}
          >
            <LancadoXNaoLancado n={nxl} ano={ano} />
          </Recolhivel>
        )}
        {bxp && (
          <Recolhivel titulo="Banco × planilha" resumo="o que casou e o que não">
            <ResumoBancoXPlanilha b={bxp} ano={ano} href="/diferencas" />
          </Recolhivel>
        )}
        {!grupo && v.maior === 2 && (
          <Recolhivel titulo="Taxa do Mercado Pago" resumo="quanto ficou de taxa">
            <TaxaDoMercadoPago v={v} />
          </Recolhivel>
        )}
        {!grupo && (
          <Recolhivel titulo={`A receber em ${extenso}`} resumo={`${reaisCurto(a.a_receber_do_mes.registrado)} registrado`}>
            <Secao titulo={`A receber em ${extenso}`} descricao="Informativo: o que vence neste mês e ainda não entrou.">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Numero rotulo="Registrado (planilha, parcelas)" centavos={a.a_receber_do_mes.registrado} href="/a-receber#registrado" />
                <Numero rotulo="Deduzido (a conferir)" centavos={a.a_receber_do_mes.deducao} href="/a-receber#deducao" />
                <Numero rotulo="Vencido de meses anteriores" centavos={a.a_receber_do_mes.vencido_antes} href="/a-receber?periodo=antes#registrado" />
              </div>
            </Secao>
          </Recolhivel>
        )}
        {v.contratos !== null && (
          <Recolhivel titulo={`Contratos assinados em ${extenso}`} resumo="pelo ZapSign">
            <ContratosDoMes v={v} />
          </Recolhivel>
        )}
        <Recolhivel titulo={`Faturamento por área em ${extenso}`} resumo="a régua de cada entrada">
          <FaturamentoPorAreaDoMes v={v} extenso={extenso} />
        </Recolhivel>
        <Recolhivel titulo="Comparação com meses anteriores" resumo={`até o dia ${diaDoMes} de cada mês`}>
          <Secao titulo="Comparação" descricao={`Do dia 1º até o dia ${diaDoMes} de cada mês, e o mês inteiro.`}>
            <Tabela legenda="Entradas, saídas e resultado: este mês contra o mês passado e o mesmo mês do ano passado" socios={comSocios}>
              <LinhaDaTabela rotulo={`${a.mes.periodo.rotulo} (até hoje)`} t={a.mes} destaque socios={comSocios} />
              <LinhaDaTabela rotulo={`${a.mes_passado.rotulo} (até dia ${diaDoMes})`} t={a.mes_passado.ate_o_mesmo_dia} comparar={a.mes} socios={comSocios} />
              <LinhaDaTabela rotulo={`${a.mes_passado.rotulo} (inteiro)`} t={a.mes_passado.mes_inteiro} socios={comSocios} />
              {a.ano_passado && (
                <>
                  <LinhaDaTabela
                    rotulo={`${a.ano_passado.rotulo} (até dia ${diaDoMes})${a.ano_passado.incompleto ? " · parcial" : ""}`}
                    t={a.ano_passado.ate_o_mesmo_dia}
                    comparar={a.mes}
                    socios={comSocios}
                  />
                  <LinhaDaTabela rotulo={`${a.ano_passado.rotulo} (inteiro)`} t={a.ano_passado.mes_inteiro} socios={comSocios} />
                </>
              )}
            </Tabela>
            {!a.ano_passado && <p className="mt-2 text-xs text-fraco">O mesmo mês do ano passado ainda não está na janela deste retrato.</p>}
          </Secao>
        </Recolhivel>
        <Recolhivel titulo="Hora de cada fonte" resumo="o dado mais novo de cada uma">
          <HoraDasFontes v={v} />
        </Recolhivel>
      </Secao>
    </>
  );
}

/** Os avisos do mês (descarte no hub, possível dobra): continuam logo abaixo dos números. */
function AvisosDoMes({ a, grupo }: { a: Agora; grupo: boolean }) {
  const itens: React.ReactNode[] = [];
  if (!grupo && a.descartadas_do_mes.linhas > 0)
    itens.push(
      <li key="descarte">
        <Link href={linkDoExtrato({ periodo: "mes", conferencia: "descartado", soma: "fora" })} className="block">
          <Aviso tom="atencao">
            <strong className="numero">{a.descartadas_do_mes.linhas}</strong>{" "}
            {a.descartadas_do_mes.linhas === 1 ? "linha do banco ficou" : "linhas do banco ficaram"} fora da soma porque o lançamento foi
            descartado no hub
            {a.descartadas_do_mes.entradas > 0 && (
              <>
                {" "}
                (<span className="numero">{reaisCurto(a.descartadas_do_mes.entradas)}</span> de entradas
                {a.descartadas_do_mes.saidas > 0 && (
                  <>
                    {" "}
                    e <span className="numero">{reaisCurto(a.descartadas_do_mes.saidas)}</span> de saídas
                  </>
                )}
                )
              </>
            )}
            . O dinheiro passou pelo banco; se o descarte foi só para limpar a aba, ele deveria contar. Ver quais →
          </Aviso>
        </Link>
      </li>,
    );
  if (a.dobras_do_mes > 0)
    itens.push(
      <li key="dobra">
        <Link href={linkDoExtrato({ periodo: "mes", dobra: true })} className="block">
          <Aviso tom="atencao">
            <strong className="numero">{a.dobras_do_mes}</strong> {a.dobras_do_mes === 1 ? "linha parece" : "linhas parecem"} o mesmo dinheiro
            contado duas vezes
            {grupo ? " (postado de novo no grupo)" : " (Pluggy × Mercado Pago)"}. Continuam na soma até alguém conferir. Ver quais →
          </Aviso>
        </Link>
      </li>,
    );
  return itens.length > 0 ? <ul className="mt-3 grid gap-2">{itens}</ul> : null;
}

/** Modo "só o grupo": no lugar do saldo (o grupo não informa saldo), como está o grupo agora. */
function OGrupoAgora({ v }: { v: Visao }) {
  const g = v.conferencia.grupo;
  const fora = v.grupo_financeiro?.fora_do_extrato ?? [];
  const leitura = g?.leitura_ia ? LEITURA_IA[g.leitura_ia] : null;
  return (
    <Secao titulo="O grupo do Financeiro agora" descricao="O grupo não informa saldo: o saldo do banco só aparece no modo completo.">
      <Cartao className="grid gap-2 text-sm">
        <p className="text-texto">
          Última mensagem no grupo: <strong className="numero">{g?.ultima_mensagem_em ? quando(g.ultima_mensagem_em) : "nenhuma"}</strong>
        </p>
        {g && (
          <p className="flex flex-wrap items-center gap-2 text-texto">
            <span className="numero">
              IA: {g.lidos_por_ia} {g.lidos_por_ia === 1 ? "comprovante lido" : "comprovantes lidos"}
              {g.pendentes !== null && `, ${g.pendentes} na fila`}
              {!!g.falhou && `, ${g.falhou} com falha`}
            </span>
            {leitura && <Selo tom={leitura.tom}>{leitura.texto}</Selo>}
          </p>
        )}
        {fora.length > 0 && (
          <p className="text-fraco">
            <span className="numero">{fora.length}</span> {fora.length === 1 ? "mensagem ficou" : "mensagens ficaram"} fora das somas (comprovante
            sem valor ou valor sem dizer se é entrada ou saída).{" "}
            <Link href="/saude#grupo" className="inline-flex min-h-11 items-center font-semibold text-marca underline-offset-2 hover:underline">
              Ver quais →
            </Link>
          </p>
        )}
      </Cartao>
      {g?.leitura_ia === "parada" && (
        <div className="mt-2">
          <Aviso tom="atencao">
            A leitura dos comprovantes pela IA está parada: há comprovante na fila e nenhum foi lido nas últimas 24 horas. As linhas seguem
            só pelo texto das mensagens.
          </Aviso>
        </div>
      )}
    </Secao>
  );
}

/** Pedido da gestão (18/10): o resumo do faturamento por área no mês; o detalhe e o mês a mês ficam em Entradas. */
function FaturamentoPorAreaDoMes({ v, extenso }: { v: Visao; extenso: string }) {
  const p = porArea(entradasDoPeriodo(v, { de: `${v.hoje.slice(0, 7)}-01`, ate: v.hoje }));
  return (
    <Secao titulo={`Faturamento por área em ${extenso}`} descricao="Pelo sócio responsável: Diego = Imobiliário, Marcos = Administrativo, Tiago = Educacional.">
      {soOGrupo(v) && (
        <p className="mb-2 text-sm text-fraco">
          No grupo quase nenhuma mensagem traz captação ou caso: a maior parte cai em “Área não identificada”.
        </p>
      )}
      {temAtribuicao(v) ? (
        <AvisoDoAtribuido p={p} nome={extenso} />
      ) : (
        <Vazio>O sócio de cada entrada chega com o contrato 2.1 do coletor (v10). Este retrato é o {v.versao}: por enquanto, só a área do caso.</Vazio>
      )}
      <div className="mt-3">
        <TabelaPorArea p={{ ...p, linhas: p.linhas.filter((l) => l.socio || l.conta.pagamentos > 0) }} legenda={`Faturamento de ${extenso} por área`} />
      </div>
      <p className="mt-2 text-sm">
        <Link href="/entradas#faturamento-area" className="inline-flex min-h-11 items-center font-semibold text-marca underline-offset-2 hover:underline">
          Ver a régua e o mês a mês →
        </Link>
      </p>
    </Secao>
  );
}

/** ZapSign (decisão de 16/10: entra já, pelo coletor). O valor vem do caso no hub. */
function ContratosDoMes({ v }: { v: Visao }) {
  if (v.contratos === null) return null;
  const mes = v.hoje.slice(0, 7);
  const doMes = v.contratos.itens.filter((c) => c.situacao === "assinado" && c.assinado_em && diaNoEscritorio(c.assinado_em).slice(0, 7) === mes);
  const valor = doMes.reduce((t, c) => t + (c.valor_do_contrato_cents ?? 0), 0);
  const recebido = doMes.reduce((t, c) => t + (c.recebido_desde_a_assinatura_cents ?? 0), 0);
  const semValor = doMes.filter((c) => c.valor_do_contrato_cents === null).length;
  const pendentes = v.contratos.itens.filter((c) => c.situacao === "pendente").length;
  return (
    <Secao titulo={`Contratos assinados em ${mesPorExtenso(mes)}`} descricao="Pelo ZapSign. O valor é o do caso no hub; recebido = o que o cliente pagou desde a assinatura.">
      {v.contratos.situacao !== "ok" && (
        <div className="mb-2">
          <Aviso tom="atencao">
            {v.contratos.situacao === "falhou" ? "A leitura do ZapSign falhou nesta rodada; os números podem estar velhos." : "O ZapSign ainda não está ligado no coletor."}
          </Aviso>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Numero
          rotulo={`${doMes.length} ${doMes.length === 1 ? "contrato assinado" : "contratos assinados"}`}
          centavos={valor}
          href="/a-receber#contratos"
          detalhe={semValor > 0 ? `${semValor} sem valor no caso do hub` : undefined}
        />
        <Numero rotulo="Já recebido desses" centavos={recebido} tom="bom" href="/a-receber#contratos" />
        <Numero rotulo="Falta receber desses" centavos={Math.max(0, valor - recebido)} href="/a-receber#contratos" detalhe={`${pendentes} esperando assinatura`} />
      </div>
    </Secao>
  );
}

function Tabela({ legenda, children, socios = false }: { legenda: string; children: React.ReactNode; socios?: boolean }) {
  return (
    <Cartao className="overflow-x-auto p-0">
      <table className="numero w-full text-[13px] sm:text-sm">
        <caption className="sr-only">{legenda}</caption>
        <thead>
          <tr className="border-b border-borda text-left text-xs text-fraco">
            <th scope="col" className="px-1.5 py-2 font-medium sm:px-3">
              Mês
            </th>
            <th scope="col" className="px-1.5 py-2 text-right font-medium sm:px-3">
              Entrou
            </th>
            <th scope="col" className="px-1.5 py-2 text-right font-medium sm:px-3">
              Saiu
            </th>
            <th scope="col" className="px-1.5 py-2 text-right font-medium sm:px-3">
              Resultado
            </th>
            {socios && (
              <th scope="col" className="px-1.5 py-2 text-right font-medium sm:px-3">
                Aos sócios
              </th>
            )}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </Cartao>
  );
}

function LinhaDaTabela({
  rotulo,
  t,
  comparar,
  destaque = false,
  href,
  nota,
  socios = false,
}: {
  rotulo: string;
  t: Totais;
  comparar?: Totais;
  destaque?: boolean;
  href?: string;
  nota?: string;
  socios?: boolean;
}) {
  const p = comparar && t.entradas > 0 ? Math.round(((comparar.entradas - t.entradas) / t.entradas) * 100) : null;
  return (
    <tr className={`border-b border-borda last:border-0 ${destaque ? "bg-superficie-2" : ""}`}>
      <th scope="row" className="px-1.5 py-2.5 text-left font-semibold text-texto sm:px-3">
        {href ? (
          <Link href={href} className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">
            {rotulo}
          </Link>
        ) : (
          rotulo
        )}
        {p !== null && (
          <span className="block text-xs font-normal text-fraco">
            este mês entrou {p === 0 ? "o mesmo" : p > 0 ? `${p}% a mais` : `${-p}% a menos`}
          </span>
        )}
        {nota && <span className="block text-xs font-normal text-fraco">{nota}</span>}
      </th>
      <td className="px-1.5 py-2.5 text-right whitespace-nowrap text-texto sm:px-3">{reaisCurto(t.entradas)}</td>
      <td className="px-1.5 py-2.5 text-right whitespace-nowrap text-texto sm:px-3">{reaisCurto(t.saidas)}</td>
      <td className={`px-1.5 py-2.5 text-right font-semibold whitespace-nowrap sm:px-3 ${t.resultado >= 0 ? "text-bom" : "text-ruim"}`}>
        {t.resultado < 0 ? "− " : "+ "}
        {reaisCurto(Math.abs(t.resultado))}
      </td>
      {socios && <td className="px-1.5 py-2.5 text-right whitespace-nowrap text-fraco sm:px-3">{t.distribuicao > 0 ? reaisCurto(t.distribuicao) : "—"}</td>}
    </tr>
  );
}

function HoraDasFontes({ v }: { v: Visao }) {
  const fontes = FONTES_DO_DINHEIRO.flatMap((id) => v.fontes.filter((f) => f.id === id && f.situacao !== "nao_existe"));
  return (
    <Secao titulo="Hora de cada fonte" descricao="O dado mais novo que cada fonte tem. Detalhes na aba Saúde dos dados.">
      <Cartao className="p-0">
        <ul className="divide-y divide-borda">
          {fontes.map((f) => {
            const s = SITUACAO_DA_FONTE[f.situacao];
            return (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                <span className="min-w-0 font-medium break-words text-texto">{f.nome}</span>
                <span className="flex items-center gap-2">
                  <span className="numero text-xs text-fraco">
                    {f.ultimo_dado_em ? (f.ultimo_dado_em.length > 10 ? quando(f.ultimo_dado_em) : dia(f.ultimo_dado_em, "x")) : "sem dado"}
                  </span>
                  <Selo tom={s.tom}>{s.texto}</Selo>
                </span>
              </li>
            );
          })}
        </ul>
      </Cartao>
      <p className="mt-2 text-sm">
        <Link href="/saude" className="inline-flex min-h-11 items-center font-semibold text-marca underline-offset-2 hover:underline">
          Ver todas as fontes →
        </Link>
      </p>
    </Secao>
  );
}
