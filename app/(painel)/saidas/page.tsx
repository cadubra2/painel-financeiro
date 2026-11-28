import Link from "next/link";
import { ListaDeGrupos } from "@/components/Grupos";
import { Aviso, Cartao, Chips, Numero, Secao, Vazio } from "@/components/ui";
import { reais, reaisCurto } from "@/lib/formato";
import { carregarPainel } from "@/lib/painel/dados";
import { rotuloDoMes } from "@/lib/caixa";
import { agrupar, categoriasQueSubiram, distribuicaoDoPeriodo, nomeDaCategoria, saidasDoPeriodo, type Grupo } from "@/lib/visao/contas";
import { linkDoExtrato } from "@/lib/visao/links";
import { soOGrupo } from "@/lib/visao/modo";
import { chipsDoPeriodo, faixaDoPeriodo, periodoDaAba, tituloDaTela } from "@/lib/visao/periodo-da-tela";
import { avisoDoBB, FONTE } from "@/lib/visao/rotulos";

export const dynamic = "force-dynamic";

export default async function Saidas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { visao: v } = await carregarPainel();
  const { chave, periodo } = periodoDaAba(v, (await searchParams).periodo);
  const linhas = saidasDoPeriodo(v, periodo);
  const total = linhas.reduce((t, l) => t + l.valor_cents, 0);
  // A distribuição aos sócios não é despesa (18/11/2026): fica fora do total e é citada à parte.
  const aosSocios = distribuicaoDoPeriodo(v, periodo);
  const totalAosSocios = aosSocios.reduce((t, l) => t + l.valor_cents, 0);
  const obra = linhas.filter((l) => l.fonte === "planilha_obra");
  const naoConferido = linhas.filter((l) => l.conferencia.situacao === "nao_conferido");
  const subiram = categoriasQueSubiram(v);
  const ext = (extra: Record<string, string>) => linkDoExtrato({ periodo: chave, direcao: "saida", soma: "na_soma", distribuicao: "sem", ...extra });
  const busca = (g: Grupo) => (g.sem ? null : ext({ q: g.chave }));
  const grupo = soOGrupo(v);

  // Já lançado para pagar: saídas com data no futuro (parcela do cartão, obra), fora da soma até o dia chegar.
  const futuras = v.extrato.filter((l) => l.direcao === "saida" && l.motivo_fora === "prevista" && l.data_no_caixa > v.hoje);
  const porMes = agrupar(futuras, (l) => l.data_no_caixa.slice(0, 7), "Sem data").sort((a, b) => a.chave.localeCompare(b.chave));

  return (
    <>
      <Secao titulo={tituloDaTela("Saídas", v, periodo)} descricao={`${faixaDoPeriodo(v, periodo)}. Só o que entra na soma (sem contar duas vezes), conferido ou não.`}>
        <Chips rotulo="Período" ativo={chave} itens={chipsDoPeriodo("/saidas")} />
        <div className={`mt-3 grid grid-cols-1 gap-3 ${grupo ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
          <Numero rotulo="Saiu" centavos={total} href={ext({})} detalhe={`${linhas.length} ${linhas.length === 1 ? "saída" : "saídas"}`} />
          {!grupo && (
            <Numero
              rotulo="Obra do escritório novo"
              centavos={obra.reduce((t, l) => t + l.valor_cents, 0)}
              href={ext({ fonte: "planilha_obra" })}
              detalhe="já incluída no que saiu"
            />
          )}
          <Numero
            rotulo="Não conferido"
            centavos={naoConferido.reduce((t, l) => t + l.valor_cents, 0)}
            href={ext({ conferencia: "nao_conferido" })}
            detalhe={`${naoConferido.length} ${naoConferido.length === 1 ? "saída" : "saídas"} ${grupo ? "que ninguém confirmou no hub" : "que a Júlia ainda não conferiu"}`}
          />
        </div>
        {grupo && (
          <div className="mt-3">
            <Aviso tom="atencao">
              O grupo quase não recebe saídas: só aparece aqui o que a equipe postou. Pessoal (salário, bolsa, pró-labore…) vem somado no mês, nunca
              por pessoa.
            </Aviso>
          </div>
        )}
        {aosSocios.length > 0 && (
          <p className="mt-3 text-sm text-fraco">
            Fora deste total: <strong className="numero text-texto">{reais(totalAosSocios)}</strong> de distribuição aos sócios (
            <span className="numero">{aosSocios.length}</span> {aosSocios.length === 1 ? "pagamento" : "pagamentos"}), que é divisão de lucro e não
            despesa.{" "}
            <Link href={ext({ distribuicao: "so" })} className="font-semibold text-marca underline-offset-2 hover:underline">
              Ver quais →
            </Link>
          </p>
        )}
        {avisoDoBB(periodo.de) && <p className="mt-2 text-xs text-fraco">{avisoDoBB(periodo.de)}</p>}
        {v.maior === 1 && (
          <div className="mt-3">
            <Aviso tom="atencao">
              Contrato {v.versao}: desde o início do financeiro só o Mercado Pago entra na soma. Saídas por Banco do Brasil, Asaas e cartões dos
              sócios ficam no Extrato, fora daqui, até o coletor mandar o 2.0.
            </Aviso>
          </div>
        )}
      </Secao>

      {!grupo && (
        <Secao titulo="O que subiu" descricao="Este mês até hoje contra a média dos 3 meses anteriores, por categoria (20% acima e pelo menos R$ 100 a mais).">
          {subiram.length === 0 ? (
            <Vazio>Nenhuma categoria subiu este mês.</Vazio>
          ) : (
            <Cartao className="p-0">
              <ul className="divide-y divide-borda">
                {subiram.map((c) => (
                  <li key={c.nome} className="px-4 py-3 text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 font-medium break-words text-texto">{c.nome}</span>
                      <span className="numero shrink-0 font-semibold text-ruim">+ {reaisCurto(c.diferenca)}</span>
                    </div>
                    <p className="numero mt-0.5 text-xs text-fraco">
                      este mês {reais(c.no_mes)} · média dos 3 anteriores {reais(c.media_anteriores)}
                    </p>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
        </Secao>

      )}

      <Secao
        id="categoria"
        titulo="Por categoria"
        descricao={grupo ? "O que a mensagem diz. Pessoal vem somado no mês, nunca por pessoa." : "A conta da planilha (ou do lançamento). Pessoal vem somado no mês, nunca por pessoa."}
      >
        <ListaDeGrupos
          grupos={agrupar(linhas, nomeDaCategoria, grupo ? "Sem categoria" : "Sem categoria (ainda não lançada)")}
          link={(g) => (g.sem ? ext({ conferencia: "nao_conferido" }) : ext({ categoria: g.chave }))}
          vazio="Nenhuma saída nesse período."
        />
      </Secao>

      <Secao
        id="fornecedor"
        titulo="Por fornecedor"
        descricao={grupo ? "Quem recebeu, lido pela IA no comprovante ou escrito na mensagem." : "Quem recebeu: o fornecedor da planilha ou o estabelecimento da compra no cartão."}
      >
        <ListaDeGrupos
          grupos={agrupar(linhas, (l) => l.pessoa?.nome, "Sem fornecedor identificado")}
          link={busca}
          limite={20}
          vazio="Nenhuma saída nesse período."
        />
      </Secao>

      {!grupo && (
        <Secao id="tipo" titulo="Fixo ou variável" descricao="Pela coluna Tipo da planilha.">
          <ListaDeGrupos grupos={agrupar(linhas, (l) => l.categoria?.tipo, "Sem tipo")} vazio="Nenhuma saída nesse período." />
        </Secao>
      )}

      <Secao id="banco" titulo="Por onde saiu" descricao="O banco, a conta ou o cartão.">
        <ListaDeGrupos grupos={agrupar(linhas, (l) => l.banco ?? FONTE[l.fonte], "Sem banco")} link={busca} vazio="Nenhuma saída nesse período." />
      </Secao>

      {!grupo && (
        <Secao id="a-pagar" titulo="Já lançado para pagar" descricao="Saídas com data no futuro (parcelas do cartão, obra). Ficam fora da soma até o dia chegar.">
          {futuras.length === 0 ? (
            <Vazio>Nada lançado para pagar adiante.</Vazio>
          ) : (
            <>
              <Cartao>
                <p className="numero text-2xl font-semibold text-texto">{reais(futuras.reduce((t, l) => t + l.valor_cents, 0))}</p>
                <p className="mt-1 text-sm text-fraco">
                  {futuras.length} {futuras.length === 1 ? "lançamento" : "lançamentos"}, por mês:
                </p>
                <ul className="numero mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                  {porMes.map((m) => (
                    <li key={m.chave} className="flex justify-between gap-2">
                      <span className="text-fraco">{m.sem ? m.nome : rotuloDoMes(m.chave)}</span>
                      <span className="font-semibold text-texto">{reaisCurto(m.total)}</span>
                    </li>
                  ))}
                </ul>
              </Cartao>
            </>
          )}
        </Secao>
      )}
    </>
  );
}
