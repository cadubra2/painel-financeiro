import { Aviso, Cartao, Chips, Secao, Selo, Vazio, type Tom } from "@/components/ui";
import { dia, quando, reais } from "@/lib/formato";
import { carregarPainel } from "@/lib/painel/dados";
import { coberturaDoExtrato } from "@/lib/visao/cobertura";
import { linkDoExtrato } from "@/lib/visao/links";
import { CONFIANCA_DO_GRUPO, LEITURA_IA, LIDO_POR, MOTIVO_FORA_DO_EXTRATO, soOGrupo } from "@/lib/visao/modo";
import { chipsDoPeriodo, nomeDoPeriodo, periodoDaAba } from "@/lib/visao/periodo-da-tela";
import { avisoDoBB, FONTE, MOTIVO_FORA, SITUACAO_DA_FONTE } from "@/lib/visao/rotulos";
import type { ConfiancaDoGrupo, GrupoDoFinanceiro, GrupoFinanceiro, LidoPor, MotivoFora } from "@/lib/visao/tipos";

export const dynamic = "force-dynamic";

const LACUNA: Record<"grave" | "atencao" | "info", { texto: string; tom: Tom; ordem: number }> = {
  grave: { texto: "Grave", tom: "ruim", ordem: 0 },
  atencao: { texto: "Atenção", tom: "atencao", ordem: 1 },
  info: { texto: "Para saber", tom: "info", ordem: 2 },
};

const AVISOS: Record<string, string> = {
  fin_comprovante_sem_par: "Comprovante sem pagamento ligado",
  fin_credito_sem_par: "Crédito no banco sem lançamento",
  fin_planilha_conferencia: "Conferência com a planilha",
  fin_export_financeiro: "Exportação do financeiro",
  fin_extrato_off: "Extrato do banco desligado",
  fin_mercado_pago_off: "Mercado Pago desligado",
  fin_planilha_off: "Planilha desligada",
};

const MOTIVOS: Record<string, string> = {
  status_nao_updated: "O Pluggy não diz que a conexão está atualizada.",
  execucao_sem_sucesso: "A última leitura do banco não deu certo.",
  produto_desatualizado: "A conta ou o cartão estão desatualizados no Pluggy.",
  sem_atualizacao_ha_36h: "Nada novo do banco há mais de 36 horas.",
  consentimento_vence_em_15_dias: "A autorização do banco vence em menos de 15 dias.",
  leitura_falhou: "Não foi possível conferir a conexão nesta rodada.",
};

/** Os ids de `grupo_financeiro.fontes_fora_do_modo`: no modo grupo essas fontes não vêm em `fontes[]`, com o nome. */
const NOME_DA_FONTE: Record<string, string> = {
  mercado_pago: "Mercado Pago",
  pluggy_conta: "conta no Pluggy",
  pluggy_cartao: "cartão no Pluggy",
  pluggy_saldos: "saldos do Pluggy",
  planilha_entradas: "planilha (entradas)",
  planilha_saidas: "planilha (saídas)",
  planilha_obra: "planilha (obra)",
  planilha_resumo: "planilha (resumo)",
  zapsign: "ZapSign",
  drive_financeiro: "Drive do Financeiro",
  moskit: "Moskit",
  astrea: "Astrea",
  banco_do_brasil: "Banco do Brasil",
  asaas: "Asaas",
  cartoes_dos_socios: "cartões dos sócios",
};

function ultimoDado(x: string | null): string {
  if (!x) return "—";
  return x.length > 10 ? quando(x) : dia(x, "x");
}

export default async function SaudeDosDados({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { visao: v, recebido_em, origem, recusado } = await carregarPainel();
  const { chave, periodo } = periodoDaAba(v, (await searchParams).periodo);
  const fontes = [...v.fontes].sort((a, b) => SITUACAO_DA_FONTE[a.situacao].ordem - SITUACAO_DA_FONTE[b.situacao].ordem);
  const lacunas = [...v.lacunas].sort((a, b) => LACUNA[a.gravidade].ordem - LACUNA[b.gravidade].ordem);
  const l = v.conferencia.lancamentos;
  const g = v.conferencia.grupo;
  const conexao = v.conexao_do_banco;
  const cobertura = coberturaDoExtrato(v, periodo);

  return (
    <>
      {recusado && (
        <div className="mt-4">
          <Aviso tom="ruim">
            Chegou um retrato mais novo que este painel não conseguiu ler ({recusado}). Estes números são do último que deu certo. Avise quem
            cuida do coletor.
          </Aviso>
        </div>
      )}

      {soOGrupo(v) && <OGrupoNaSaude g={v.conferencia.grupo} gf={v.grupo_financeiro} ano={v.hoje.slice(0, 4)} />}

      {conexao && (
        <Secao titulo="Conexão do banco (Pluggy)" descricao="É por ela que o extrato e o saldo do Mercado Pago chegam.">
          {conexao.precisa_reconectar ? (
            <div role="alert" className="rounded-2xl border-2 border-ruim bg-ruim-fundo p-4">
              <p className="text-base font-semibold text-ruim">{conexao.o_que_fazer ?? "Reconectar o Mercado Pago em meu.pluggy.ai"}</p>
              {conexao.motivos.length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-sm text-texto">
                  {conexao.motivos.map((m) => (
                    <li key={m}>{MOTIVOS[m] ?? m}</li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-fraco">
                Última atualização do banco: {quando(conexao.ultima_atualizacao_em)} · conferido em {quando(conexao.lida_em)}
              </p>
            </div>
          ) : (
            <Cartao className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-texto">
                {conexao.falha_na_leitura ?? `Conectado. Última atualização do banco: ${quando(conexao.ultima_atualizacao_em)}.`}
              </span>
              <Selo tom={conexao.falha_na_leitura ? "atencao" : "bom"}>{conexao.falha_na_leitura ? "Não conferida" : "Em dia"}</Selo>
            </Cartao>
          )}
          {conexao.consentimento_expira_em && (
            <p className="mt-2 text-xs text-fraco">A autorização do banco vence em {quando(conexao.consentimento_expira_em)}.</p>
          )}
        </Secao>
      )}

      {/* Desde outubro de 2026 o escritório não usa o Banco do Brasil: o aviso fica só para os períodos que pegam meses anteriores. */}
      {avisoDoBB(periodo.de) && (
        <div className="mt-4">
          <Aviso tom="info">{avisoDoBB(periodo.de)}</Aviso>
        </div>
      )}

      <Secao titulo="O que está faltando" descricao="Buracos nos dados que deixam os números menos completos.">
        {lacunas.length === 0 ? (
          <Vazio>Nada faltando.</Vazio>
        ) : (
          <ul className="grid gap-3">
            {lacunas.map((x) => {
              const s = LACUNA[x.gravidade];
              return (
                <li key={x.codigo}>
                  <Cartao>
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm font-medium break-words text-texto">{x.texto}</p>
                      <Selo tom={s.tom}>{s.texto}</Selo>
                    </div>
                    {x.o_que_fazer && (
                      <p className="mt-2 text-sm text-texto">
                        <strong>Para fechar:</strong> {x.o_que_fazer}
                      </p>
                    )}
                  </Cartao>
                </li>
              );
            })}
          </ul>
        )}
      </Secao>

      <Secao
        id="fontes-do-extrato"
        titulo={`O que o extrato tem de cada fonte em ${nomeDoPeriodo(v, periodo)}`}
        descricao="Quantas linhas no período, quantas entram na soma, por que as outras ficam fora e quantas a Júlia ainda não conferiu. As datas são de tudo o que a fonte tem neste retrato."
      >
        <Chips rotulo="Período" ativo={chave} itens={chipsDoPeriodo("/saude", "fontes-do-extrato")} />
        <div className="mt-3">
          {cobertura.length === 0 ? (
            <Vazio>O extrato veio vazio.</Vazio>
          ) : (
            <Cartao className="p-0">
              <ul className="divide-y divide-borda">
                {cobertura.map((c) => (
                  <li key={c.fonte}>
                    <a
                      href={linkDoExtrato({ periodo: chave, fonte: c.fonte })}
                      className="block px-4 py-2.5 text-sm hover:bg-superficie-2 focus-visible:outline-2 focus-visible:outline-marca"
                    >
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-semibold text-texto">{FONTE[c.fonte]}</span>
                        <span className="numero text-xs text-fraco">
                          tem de {dia(c.de, "x")} a {dia(c.ate, "x")}
                        </span>
                      </span>
                      <span className="numero mt-0.5 block text-xs text-fraco">
                        {c.linhas} {c.linhas === 1 ? "linha" : "linhas"} · {c.na_soma} na soma ·{" "}
                        <span className={c.nao_conferidas > 0 ? "font-semibold text-atencao" : ""}>{c.nao_conferidas} sem conferir</span>
                      </span>
                      {Object.keys(c.fora_por_motivo).length > 0 && (
                        <span className="mt-0.5 block text-xs text-fraco">
                          Fora da soma:{" "}
                          {(Object.entries(c.fora_por_motivo) as [MotivoFora, number][])
                            .sort((x, y) => y[1] - x[1])
                            .map(([m, n]) => `${n} ${MOTIVO_FORA[m]}`)
                            .join(" · ")}
                        </span>
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </Cartao>
          )}
        </div>
      </Secao>

      <Secao titulo="Cada fonte de dados" descricao="Quando foi lida pela última vez, desde quando tem dado e qual é o dado mais novo.">
        <ul className="grid gap-2">
          {fontes.map((f) => {
            const s = SITUACAO_DA_FONTE[f.situacao];
            return (
              <li key={f.id}>
                <Cartao className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 text-sm font-semibold break-words text-texto">{f.nome}</h3>
                    <Selo tom={s.tom}>{s.texto}</Selo>
                  </div>
                  <dl className="numero mt-1 grid grid-cols-1 gap-x-4 text-xs text-fraco sm:grid-cols-2">
                    <div>
                      <dt className="inline">Lida em: </dt>
                      <dd className="inline">{quando(f.ultima_leitura_em)}</dd>
                    </div>
                    <div>
                      <dt className="inline">Dado mais novo: </dt>
                      <dd className="inline">{ultimoDado(f.ultimo_dado_em)}</dd>
                    </div>
                    {f.cobre_desde && (
                      <div>
                        <dt className="inline">Tem dado desde: </dt>
                        <dd className="inline">{dia(f.cobre_desde, "x")}</dd>
                      </div>
                    )}
                    {(f.registros !== null || f.na_janela !== null) && (
                      <div>
                        <dt className="inline">Registros: </dt>
                        <dd className="inline">
                          {f.registros ?? "—"}
                          {f.na_janela !== null && ` (${f.na_janela} neste retrato)`}
                        </dd>
                      </div>
                    )}
                    {f.esperado_a_cada_horas !== null && (
                      <div>
                        <dt className="inline">Esperado a cada: </dt>
                        <dd className="inline">{f.esperado_a_cada_horas < 1 ? `${Math.round(f.esperado_a_cada_horas * 60)} min` : `${f.esperado_a_cada_horas} h`}</dd>
                      </div>
                    )}
                  </dl>
                  {f.observacao && <p className="mt-1 text-xs text-texto">{f.observacao}</p>}
                </Cartao>
              </li>
            );
          })}
        </ul>
      </Secao>

      <Secao titulo="Conferência da Júlia" descricao="Os lançamentos do hub e o grupo do Financeiro. Nada aqui esconde linha do painel: só mostra o quanto já foi conferido.">
        <Cartao>
          <dl className="numero grid grid-cols-3 gap-2 text-sm">
            <div>
              <dt className="text-fraco">Rascunhos</dt>
              <dd className="text-lg font-semibold text-texto">{l.por_status.rascunho}</dd>
            </div>
            <div>
              <dt className="text-fraco">Confirmados</dt>
              <dd className="text-lg font-semibold text-texto">{l.por_status.confirmado}</dd>
            </div>
            <div>
              <dt className="text-fraco">Descartados</dt>
              <dd className="text-lg font-semibold text-texto">{l.por_status.descartado}</dd>
            </div>
          </dl>
          <dl className="numero mt-3 grid grid-cols-3 gap-2 border-t border-borda pt-3 text-sm">
            <div>
              <dt className="text-fraco">Rascunho até 3 dias</dt>
              <dd className="font-semibold text-texto">{l.rascunhos_por_idade.ate_3_dias}</dd>
            </div>
            <div>
              <dt className="text-fraco">3 a 7 dias</dt>
              <dd className="font-semibold text-texto">{l.rascunhos_por_idade.de_3_a_7_dias}</dd>
            </div>
            <div>
              <dt className="text-fraco">Mais de 7 dias</dt>
              <dd className={`font-semibold ${l.rascunhos_por_idade.mais_de_7_dias > 0 ? "text-atencao" : "text-texto"}`}>
                {l.rascunhos_por_idade.mais_de_7_dias}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-fraco">
            Rascunho mais antigo: {quando(l.rascunho_mais_antigo_em)}
            {l.confirmados_ultimos_30d !== null && <> · confirmados nos últimos 30 dias: {l.confirmados_ultimos_30d}</>}
            {l.escondidos_antes_do_inicio !== null && <> · {l.escondidos_antes_do_inicio} antigos (antes do início) só contados</>}
          </p>
        </Cartao>
        {g && (
          <Cartao className="mt-2 text-sm">
            <p className="font-semibold text-texto">Grupo do Financeiro (WhatsApp)</p>
            <p className="numero mt-1 text-fraco">
              {g.desde_o_inicio} mensagens desde o início do financeiro ({g.com_anexo_desde_o_inicio} com anexo) · {g.mensagens} no total · última em{" "}
              {quando(g.ultima_mensagem_em)}
            </p>
            <p className="numero mt-1 text-fraco">
              Lidas por IA: {g.lidos_por_ia} · lançamentos com contato: {g.lancamentos_com_contato} · com caso: {g.lancamentos_com_caso}
            </p>
            {g.leitura_ia && (
              <p className="numero mt-1 flex flex-wrap items-center gap-2 text-fraco">
                Leitura da IA: <Selo tom={LEITURA_IA[g.leitura_ia].tom}>{LEITURA_IA[g.leitura_ia].texto}</Selo>
                {g.pendentes !== null && <span>{g.pendentes} na fila</span>}
                {g.ultima_leitura_ia_em && <span>· última em {quando(g.ultima_leitura_ia_em)}</span>}
              </p>
            )}
          </Cartao>
        )}
      </Secao>

      {v.conferencia.avisos_abertos.length > 0 && (
        <Secao titulo="Avisos abertos na Central do hub">
          <ul className="grid gap-2">
            {v.conferencia.avisos_abertos.map((a) => (
              <li key={a.tipo}>
                <Cartao className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span className="min-w-0 break-words text-texto">{AVISOS[a.tipo] ?? a.tipo}</span>
                  <span className="numero shrink-0 text-fraco">
                    {a.quantidade} · desde {quando(a.mais_antigo_em)}
                  </span>
                </Cartao>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      <Secao titulo="Este retrato">
        <Cartao className="grid gap-1 text-sm text-fraco">
          <p>Montado na VPS em {quando(v.gerado_em)}.</p>
          <p>{origem === "guardado" ? `Recebido pelo painel em ${quando(recebido_em)}.` : "É o exemplo com dados falsos."}</p>
          {v.coletor && (
            <p>
              Coletor {v.coletor.versao} · roda a cada {v.coletor.intervalo_minutos} min
              {v.coletor.rodada_ms !== null && ` · a última rodada levou ${(v.coletor.rodada_ms / 1000).toFixed(1).replace(".", ",")} s`}.
            </p>
          )}
          {soOGrupo(v) && <p>Modo: só o grupo do Financeiro. A troca para o modo completo é feita na VPS, no coletor.</p>}
          <p>
            Contrato {v.versao} · financeiro no hub desde {dia(v.parametros.inicio_do_financeiro, "x")} · janela de {dia(v.parametros.janela_de, "x")} a{" "}
            {dia(v.parametros.janela_ate, "x")} · {v.extrato.length} linhas no extrato.
          </p>
        </Cartao>
      </Secao>
    </>
  );
}

/** Modo "só o grupo" (2.3.0): a leitura da IA, o livro do grupo na VPS e o que ficou fora das somas. */
function OGrupoNaSaude({ g, gf, ano }: { g: GrupoDoFinanceiro | null; gf: GrupoFinanceiro | null; ano: string }) {
  const fora = gf?.fontes_fora_do_modo.map((id) => NOME_DA_FONTE[id] ?? id) ?? [];
  return (
    <Secao
      id="grupo"
      titulo="O grupo do Financeiro"
      descricao={`Neste modo o painel lê só o grupo do WhatsApp do Financeiro${fora.length > 0 ? `. Ficam de fora: ${fora.join(", ")}` : ""}.`}
    >
      <div className="grid gap-2">
        {g && (
          <Cartao className="text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-texto">Leitura dos comprovantes pela IA</p>
              {g.leitura_ia && <Selo tom={LEITURA_IA[g.leitura_ia].tom}>{LEITURA_IA[g.leitura_ia].texto}</Selo>}
            </div>
            <p className="numero mt-1 text-fraco">
              {g.lidos_por_ia} lidos
              {g.pendentes !== null && ` · ${g.pendentes} na fila`}
              {g.falhou !== null && ` · ${g.falhou} com falha`}
              {g.pulada !== null && ` · ${g.pulada} pulados`} · última leitura {g.ultima_leitura_ia_em ? quando(g.ultima_leitura_ia_em) : "nenhuma"}
            </p>
            <p className="numero mt-1 text-fraco">
              Última mensagem no grupo: {quando(g.ultima_mensagem_em)}
              {g.linhas_com_valor !== null && ` · ${g.linhas_com_valor} linhas com valor escrito`}
              {g.arquivos_sem_valor !== null && ` · ${g.arquivos_sem_valor} comprovantes sozinhos, sem valor`}
            </p>
            {g.leitura_ia === "parada" && (
              <p className="mt-2 text-texto">Parada = há comprovante na fila e nenhum foi lido nas últimas 24 horas. Avise quem cuida do hub.</p>
            )}
          </Cartao>
        )}

        {gf && (
          <>
            <Cartao className="text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-texto">Livro do grupo (na VPS)</p>
                <Selo tom={gf.livro.ligado ? "bom" : "ruim"}>{gf.livro.ligado ? "Ligado" : "Desligado"}</Selo>
              </div>
              <p className="numero mt-1 text-fraco">
                {gf.livro.mensagens} mensagens desde {gf.livro.desde ? dia(gf.livro.desde, "x") : "—"} · {gf.livro.linhas} linhas ·{" "}
                {gf.livro.apagadas_no_hub} já apagadas no hub e guardadas no livro · atualizado em {quando(gf.livro.atualizado_em)}
              </p>
              {!gf.livro.ligado && (
                <p className="mt-2 font-semibold text-ruim">Com o livro desligado, o que a poda do hub apagar (30 dias) some do painel.</p>
              )}
            </Cartao>

            <Cartao className="text-sm">
              <p className="font-semibold text-texto">O que o grupo trouxe</p>
              <p className="numero mt-1 text-fraco">
                {gf.contagem.linhas} linhas · {gf.contagem.entradas} entradas · {gf.contagem.saidas} saídas · {gf.contagem.sem_comprovante} sem
                comprovante · {gf.contagem.valores_divergem} com valores divergentes · {gf.contagem.tambem_no_banco} já no banco
              </p>
              <p className="numero mt-1 text-fraco">
                {(Object.keys(LIDO_POR) as LidoPor[]).map((k) => `${LIDO_POR[k]}: ${gf.contagem.lido_por[k] ?? 0}`).join(" · ")}
              </p>
              <p className="numero mt-1 text-fraco">
                {(Object.keys(CONFIANCA_DO_GRUPO) as ConfiancaDoGrupo[])
                  .map((k) => `${CONFIANCA_DO_GRUPO[k].texto}: ${gf.contagem.confianca[k] ?? 0}`)
                  .join(" · ")}
              </p>
            </Cartao>

            <Cartao className="p-0 text-sm">
              <p className="px-4 pt-3 font-semibold text-texto">Fora das somas ({gf.fora_do_extrato.length})</p>
              <p className="px-4 text-xs text-fraco">Mensagens que não entram em nenhum número: comprovante sem valor, ou valor sem dizer se é entrada ou saída.</p>
              {gf.fora_do_extrato.length === 0 ? (
                <p className="px-4 py-3 text-fraco">Nenhuma.</p>
              ) : (
                <ul className="mt-2 divide-y divide-borda border-t border-borda">
                  {gf.fora_do_extrato.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-2.5">
                      <span className="min-w-0 break-words text-texto">
                        <span className="numero text-fraco">{dia(f.data, ano)}</span> · {MOTIVO_FORA_DO_EXTRATO[f.motivo]}
                      </span>
                      <span className="numero shrink-0 font-semibold text-texto">{f.valor_cents === null ? "sem valor" : reais(f.valor_cents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
          </>
        )}
      </div>
    </Secao>
  );
}
