import { ListaDeGrupos } from "@/components/Grupos";
import { AvisoDoAtribuido, MesAMesPorArea, ORDEM_DAS_REGUAS, TabelaPorArea } from "@/components/PorArea";
import { deOndeVeioQuemFechou, MesAMesPorSocio, porcento, TabelaPorSocio } from "@/components/PorSocio";
import { Aviso, Chips, Numero, Secao, Vazio } from "@/components/ui";
import { reaisCurto } from "@/lib/formato";
import { carregarPainel } from "@/lib/painel/dados";
import { agrupar, entradasDoPeriodo, porSocio, porSocioMesAMes, sociosDa, temAtribuicao, TIPO_DE_ENTRADA, type Grupo } from "@/lib/visao/contas";
import { linkDoExtrato } from "@/lib/visao/links";
import { CONFIANCA_DO_GRUPO, soOGrupo } from "@/lib/visao/modo";
import { porArea, porAreaMesAMes } from "@/lib/visao/por-area";
import { chipsDoPeriodo, faixaDoPeriodo, nomeDoPeriodo, periodoDaAba, tituloDaTela } from "@/lib/visao/periodo-da-tela";
import { CONFERENCIA, FONTE } from "@/lib/visao/rotulos";
import type { ConfiancaDoGrupo, LinhaDoExtrato, TipoDeEntrada, Visao } from "@/lib/visao/tipos";

export const dynamic = "force-dynamic";

export default async function Entradas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { visao: v } = await carregarPainel();
  const { chave, periodo } = periodoDaAba(v, (await searchParams).periodo);
  const linhas = entradasDoPeriodo(v, periodo);
  const total = linhas.reduce((t, l) => t + l.valor_cents, 0);
  const clientes = new Set(linhas.map(chaveDoCliente).filter(Boolean));
  const naoConferido = linhas.filter((l) => l.conferencia.situacao === "nao_conferido");
  const ext = (extra: Record<string, string>) => linkDoExtrato({ periodo: chave, direcao: "entrada", soma: "na_soma", ...extra });
  const busca = (g: Grupo) => (g.sem ? null : ext({ q: g.chave }));
  const grupo = soOGrupo(v);

  const SECOES: { id: string; titulo: string; descricao: string; grupos: Grupo[]; link?: (g: Grupo) => string | null; limite?: number }[] = [
    {
      id: "tipo",
      titulo: "Por tipo",
      descricao: "Consulta, contrato, parcela, êxito… (da conta da planilha ou do lançamento).",
      grupos: agrupar(linhas, (l) => l.categoria?.tipo_de_entrada, "Sem tipo", (k) => TIPO_DE_ENTRADA[k as TipoDeEntrada] ?? k),
      link: (g) => (g.sem ? null : ext({ categoria: g.chave })),
    },
    {
      id: "advogado",
      titulo: "Por advogado",
      descricao: "O advogado responsável pelo caso, pelo primeiro nome.",
      grupos: agrupar(linhas, (l) => l.caso?.advogado, "Sem caso ligado"),
      link: (g) => (g.sem ? null : ext({ advogado: g.chave })),
    },
    {
      id: "area",
      titulo: "Por área",
      descricao: "A área do caso (ou a coluna da planilha).",
      grupos: agrupar(linhas, (l) => l.caso?.area, "Sem área"),
      link: (g) => (g.sem ? null : ext({ area: g.chave })),
    },
    {
      id: "captacao",
      titulo: "Por captação",
      descricao: "Quem trouxe o cliente.",
      // No grupo, a captação é a "Captação X" escrita na mensagem (atribuicao.quem_fechou, 2.3.0).
      grupos: agrupar(
        linhas,
        (l) => l.caso?.captacao ?? l.conferencia.lancamento?.captacao ?? (l.fonte === "grupo_financeiro" ? l.atribuicao?.quem_fechou : null),
        "Sem captação",
      ),
      link: busca,
    },
    {
      id: "origem",
      titulo: "Por origem",
      descricao: "Por onde o cliente chegou (Instagram, indicação…).",
      grupos: agrupar(linhas, (l) => l.caso?.origem, "Sem origem"),
      link: busca,
    },
    {
      id: "cliente",
      titulo: "Por cliente",
      descricao: grupo
        ? "Quem pagou. O nome vem da IA no comprovante, do contato no hub ou de um palpite do texto (o selo “Nome a conferir” no Extrato)."
        : "Quem pagou. O nome vem do hub ou da planilha.",
      grupos: agrupar(linhas, (l) => l.pessoa?.nome, "Sem pagador identificado"),
      link: (g) => (g.sem ? null : ext({ cliente: g.chave })),
      limite: 25,
    },
    {
      id: "banco",
      titulo: "Por onde entrou",
      descricao: "O banco ou a conta em que o dinheiro caiu.",
      grupos: agrupar(linhas, (l) => l.banco ?? FONTE[l.fonte], "Sem banco"),
      link: busca,
    },
    ...(grupo
      ? [
          {
            id: "confianca",
            titulo: "Por confiança",
            descricao: "Alta = texto e IA dão o mesmo valor; média = só um dos dois leu; baixa = divergem, valor sem “R$” ou sem comprovante.",
            grupos: agrupar(linhas, (l) => l.grupo?.confianca, "Sem selo", (k) => CONFIANCA_DO_GRUPO[k as ConfiancaDoGrupo]?.texto ?? k),
            link: (g: Grupo) => (g.sem ? null : ext({ confianca: g.chave })),
          },
        ]
      : []),
  ];

  return (
    <>
      <Secao titulo={tituloDaTela("Entradas", v, periodo)} descricao={`${faixaDoPeriodo(v, periodo)}. Só o que entra na soma (sem contar duas vezes), conferido ou não.`}>
        <Chips rotulo="Período" ativo={chave} itens={chipsDoPeriodo("/entradas")} />
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Numero rotulo="Entrou" centavos={total} tom="bom" href={ext({})} detalhe={`${linhas.length} ${linhas.length === 1 ? "entrada" : "entradas"}`} />
          <Numero
            rotulo="Ticket médio"
            centavos={clientes.size > 0 ? Math.round(total / clientes.size) : 0}
            detalhe={`entrou ÷ ${clientes.size} ${clientes.size === 1 ? "cliente que pagou" : "clientes que pagaram"}`}
          />
          <Numero
            rotulo={CONFERENCIA.nao_conferido.texto}
            centavos={naoConferido.reduce((t, l) => t + l.valor_cents, 0)}
            href={ext({ conferencia: "nao_conferido" })}
            detalhe={`${naoConferido.length} ${naoConferido.length === 1 ? "entrada" : "entradas"} ${grupo ? "que ninguém confirmou no hub" : "que a Júlia ainda não conferiu"}`}
          />
        </div>
        {v.maior === 1 && (
          <div className="mt-3">
            <Aviso tom="atencao">
              Contrato {v.versao}: desde o início do financeiro só o Mercado Pago entra na soma. Entradas por Banco do Brasil e Asaas ficam no
              Extrato, fora daqui, até o coletor mandar o 2.0.
            </Aviso>
          </div>
        )}
        <nav aria-label="Ir para" className="mt-3 flex flex-wrap gap-2 text-sm">
          <a href="#faturamento-area" className="rounded-full bg-superficie-2 px-3 py-1.5 font-semibold text-fraco hover:text-texto focus-visible:outline-2 focus-visible:outline-marca">
            Faturamento por área
          </a>
          <a href="#socio" className="rounded-full bg-superficie-2 px-3 py-1.5 font-semibold text-fraco hover:text-texto focus-visible:outline-2 focus-visible:outline-marca">
            Por sócio
          </a>
          {SECOES.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-full bg-superficie-2 px-3 py-1.5 font-semibold text-fraco hover:text-texto focus-visible:outline-2 focus-visible:outline-marca">
              {s.titulo}
            </a>
          ))}
        </nav>
      </Secao>

      <FaturamentoPorArea v={v} linhas={linhas} nome={nomeDoPeriodo(v, periodo)} />

      <PorSocioDoPeriodo v={v} linhas={linhas} nome={nomeDoPeriodo(v, periodo)} ext={ext} />

      {SECOES.map((s) => (
        <Secao key={s.id} id={s.id} titulo={s.titulo} descricao={s.descricao}>
          <ListaDeGrupos grupos={s.grupos} link={s.link} limite={s.limite} vazio="Nenhuma entrada nesse período." />
        </Secao>
      ))}

      <p className="mt-6 text-xs text-fraco">Total do período: {reaisCurto(total)}. Cada lista soma o mesmo total.</p>
    </>
  );
}

function chaveDoCliente(l: LinhaDoExtrato): string | null {
  return l.pessoa?.cliente_id ?? l.pessoa?.nome ?? null;
}

/** Contrato 2.1.0 (pedido do Coletor v10): quanto cada sócio trouxe, pelas duas contas lado a lado. */
function PorSocioDoPeriodo({ v, linhas, nome, ext }: { v: Visao; linhas: LinhaDoExtrato[]; nome: string; ext: (extra: Record<string, string>) => string }) {
  const descricao =
    "Duas contas lado a lado: (a) o advogado responsável do caso ligado à entrada; (b) quem fechou o contrato (a captação da planilha, a do caso ou o ganho registrado no hub). Cada coluna soma o total de entradas.";
  if (!temAtribuicao(v)) {
    return (
      <Secao id="socio" titulo="Por sócio" descricao={descricao}>
        <Vazio>Chega com o contrato 2.1 do coletor (v10). Este retrato é o {v.versao}.</Vazio>
      </Secao>
    );
  }
  const p = porSocio(linhas, sociosDa(v));
  const origem = deOndeVeioQuemFechou(p);
  return (
    <Secao id="socio" titulo="Por sócio" descricao={descricao}>
      {soOGrupo(v) && (
        <p className="mb-2 text-sm text-fraco">
          Só o grupo: quase nenhuma mensagem traz caso, e poucas trazem “Captação” escrita. Por isso “Sem sócio identificado” fica com quase tudo; no
          modo completo, a planilha e o hub dizem o sócio.
        </p>
      )}
      <Aviso tom={p.atribuido.pelo_advogado < 0.5 || p.atribuido.por_quem_fechou < 0.5 ? "atencao" : "info"}>
        Em {nome}, dá para atribuir a um sócio <strong className="numero">{porcento(p.atribuido.pelo_advogado)}</strong> do que entrou pelo
        advogado do caso e <strong className="numero">{porcento(p.atribuido.por_quem_fechou)}</strong> por quem fechou. O resto fica em
        “Sem sócio identificado” (ou Base de Clientes e Outros). {origem}
      </Aviso>
      <div className="mt-3">
        <TabelaPorSocio p={p} legenda={`Entradas de ${nome} por sócio, pelas duas contas`} linkDoAdvogado={(a) => ext({ advogado: a })} />
      </div>
      <details className="mt-3 rounded-xl border border-borda bg-superficie">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-sm font-semibold text-texto focus-visible:outline-2 focus-visible:outline-marca">
          Ver mês a mês por sócio
        </summary>
        <div className="border-t border-borda p-2">
          <MesAMesPorSocio meses={porSocioMesAMes(v)} />
        </div>
      </details>
    </Secao>
  );
}

/** Pedido da gestão (18/10): o faturamento por área do escritório, pelo advogado responsável. */
function FaturamentoPorArea({ v, linhas, nome }: { v: Visao; linhas: LinhaDoExtrato[]; nome: string }) {
  const p = porArea(linhas);
  return (
    <Secao id="faturamento-area" titulo="Faturamento por área" descricao={ORDEM_DAS_REGUAS}>
      {!temAtribuicao(v) && (
        <div className="mb-3">
          <Vazio>O sócio de cada entrada chega com o contrato 2.1 do coletor (v10). Este retrato é o {v.versao}: por enquanto, só a área do caso.</Vazio>
        </div>
      )}
      <AvisoDoAtribuido p={p} nome={nome} />
      <div className="mt-3">
        <TabelaPorArea p={p} legenda={`Faturamento de ${nome} por área`} />
      </div>
      <details className="mt-3 rounded-xl border border-borda bg-superficie">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-sm font-semibold text-texto focus-visible:outline-2 focus-visible:outline-marca">
          Ver mês a mês por área
        </summary>
        <div className="border-t border-borda p-2">
          <MesAMesPorArea meses={porAreaMesAMes(v)} />
        </div>
      </details>
    </Secao>
  );
}
