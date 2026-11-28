import { Dinheiro, Selo } from "@/components/ui";
import { COMO_EH_DISTRIBUICAO, ehDistribuicao } from "@/lib/visao/distribuicao";
import { dia, quando, reais } from "@/lib/formato";
import { nomeDaCategoria, TIPO_DE_ENTRADA } from "@/lib/visao/contas";
import { CONFIANCA_DO_GRUPO, DE_ONDE, LIDO_POR, selosDoGrupo } from "@/lib/visao/modo";
import {
  COMO_LIGOU,
  CONFERENCIA,
  FONTE,
  FONTE_CURTA,
  MOTIVO_FORA,
  PAPEL,
  PAR,
  STATUS_DO_CASO,
  STATUS_DO_LANCAMENTO,
} from "@/lib/visao/rotulos";
import { mesPorExtenso } from "@/lib/caixa";
import type { LeituraDoGrupo, LinhaDoExtrato } from "@/lib/visao/tipos";

/**
 * Uma transação. Fechada: dia, o que foi, quem, quanto e os selos (fonte, conferência, fora da soma, dobra).
 * Aberta (toque): tudo o que o retrato sabe dela. <details> funciona sem JavaScript.
 */
export function ItemDoExtrato({
  l,
  ano,
  vizinhas,
}: {
  l: LinhaDoExtrato;
  ano: string;
  /** Outras linhas citadas (par e possível dobra), para descrever sem sair da tela. */
  vizinhas: Map<string, LinhaDoExtrato>;
}) {
  const c = CONFERENCIA[l.conferencia.situacao];
  return (
    <li id={l.id} className="scroll-mt-4">
      <details className={`group rounded-2xl border bg-superficie ${l.possivel_dobra_com.length > 0 && l.na_soma ? "border-atencao" : "border-borda"}`}>
        <summary className="cursor-pointer list-none rounded-2xl p-3 focus-visible:outline-2 focus-visible:outline-marca [&::-webkit-details-marker]:hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold break-words text-texto">{l.descricao}</p>
              <p className="text-xs break-words text-fraco">
                <span className="numero">{dia(l.data_no_caixa, ano)}</span>
                {l.pessoa?.nome && <> · {l.pessoa.nome}</>}
                {l.caso?.advogado && <> · {l.caso.advogado}</>}
              </p>
            </div>
            <Dinheiro
              centavos={l.valor_cents}
              direcao={l.direcao}
              apagado={!l.na_soma}
              className="shrink-0 text-sm font-semibold"
            />
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            <Selo tom="neutro" titulo={FONTE[l.fonte]}>
              {l.banco && l.banco !== "Mercado Pago" ? l.banco : FONTE_CURTA[l.fonte]}
            </Selo>
            <Selo tom={c.tom}>{c.texto}</Selo>
            {!l.na_soma && <Selo tom="neutro">fora da soma</Selo>}
            {l.na_soma && l.possivel_dobra_com.length > 0 && <Selo tom="atencao">possível dobra</Selo>}
            {l.situacao === "pendente" && <Selo tom="info">pendente no banco</Selo>}
            {l.agregada && <Selo tom="info">soma do mês</Selo>}
            {ehDistribuicao(l) && <Selo tom="info">distribuição aos sócios</Selo>}
            {l.grupo &&
              selosDoGrupo(l.grupo).map((s) => (
                <Selo key={s.texto} tom={s.tom} titulo={s.titulo}>
                  {s.texto}
                </Selo>
              ))}
          </div>
        </summary>

        <DetalheDaLinha l={l} ano={ano} vizinhas={vizinhas} />
      </details>
    </li>
  );
}

/** Tudo o que o retrato sabe de uma linha (o "aberto" do Extrato). Serve no servidor e no aparelho. */
export function DetalheDaLinha({ l, ano, vizinhas }: { l: LinhaDoExtrato; ano: string; vizinhas: Map<string, LinhaDoExtrato> }) {
  const categoria = nomeDaCategoria(l);
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-1 border-t border-borda px-3 py-3 text-xs sm:grid-cols-[auto_1fr]">
      <Campo nome="Na soma">
        {l.na_soma ? "sim" : `não — ${l.motivo_fora ? MOTIVO_FORA[l.motivo_fora] : "fora"}`}
      </Campo>
      {l.na_soma && l.possivel_dobra_com.length > 0 && (
        <Campo nome="Possível dobra">
          Parece o mesmo dinheiro que <Citadas ids={l.possivel_dobra_com} vizinhas={vizinhas} ano={ano} />. As duas seguem na soma; o
          painel só avisa.
        </Campo>
      )}
      {ehDistribuicao(l) && (
        <Campo nome="Distribuição aos sócios">
          Divisão de lucro, não despesa: fica fora do “Saiu” e do resultado do mês e aparece à parte.{" "}
          {COMO_EH_DISTRIBUICAO[l.distribuicao!]}
        </Campo>
      )}
      <Campo nome="Fonte">
        {FONTE[l.fonte]}
        {l.banco && <> · passou por {l.banco}</>}
        {l.conta && <> · {l.conta === "cartao_credito" ? "cartão de crédito" : "conta"}</>}
      </Campo>
      <Campo nome="Dia">
        {dia(l.data, "x")}
        {l.data_no_caixa !== l.data && <> · conta no caixa em {dia(l.data_no_caixa, "x")}</>}
        {l.ocorrido_em && <> · {quando(l.ocorrido_em)}</>}
      </Campo>
      {(l.bruto_cents !== null || l.taxa_cents !== null) && (
        <Campo nome="Valor">
          {l.bruto_cents !== null && <>bruto {reais(l.bruto_cents)}</>}
          {l.taxa_cents !== null && <> · taxa {reais(l.taxa_cents)}</>} · líquido {reais(l.valor_cents)}
        </Campo>
      )}
      {(categoria || l.categoria?.tipo_de_entrada) && (
        <Campo nome="Categoria">
          {[
            categoria,
            l.categoria?.plano && l.categoria.plano !== l.categoria.conta ? l.categoria.plano : null,
            l.categoria?.tipo_de_entrada ? TIPO_DE_ENTRADA[l.categoria.tipo_de_entrada] : null,
            l.categoria?.tipo,
            l.categoria?.operacional === false ? "não operacional" : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Campo>
      )}
      {l.pessoa && (
        <Campo nome={PAPEL[l.pessoa.papel] ?? "Pessoa"}>
          {l.pessoa.nome ?? "sem nome"}
          {l.pessoa.como_ligou && <> · ligado {COMO_LIGOU[l.pessoa.como_ligou] ?? l.pessoa.como_ligou}</>}
        </Campo>
      )}
      {l.caso && (
        <Campo nome="Caso">
          {[
            l.caso.area,
            l.caso.advogado && `advogado ${l.caso.advogado}`,
            l.caso.captacao && `captação ${l.caso.captacao}`,
            l.caso.origem && `veio por ${l.caso.origem}`,
            l.caso.status && STATUS_DO_CASO[l.caso.status],
          ]
            .filter(Boolean)
            .join(" · ") || "—"}
        </Campo>
      )}
      <Campo nome="Conferência">
        {CONFERENCIA[l.conferencia.situacao].texto}
        {l.conferencia.por && <> pela {l.conferencia.por === "planilha" ? "planilha (Júlia lançou)" : "Júlia no hub"}</>}
        {l.conferencia.em && <> em {quando(l.conferencia.em)}</>}
        {l.conferencia.linha_da_planilha !== null && <> · linha {l.conferencia.linha_da_planilha} da planilha</>}
        {l.conferencia.par && l.conferencia.par !== "nao_se_aplica" && <> · {PAR[l.conferencia.par]}</>}
        {l.conferencia.regua === "alfa_do_mes" && <> · assinatura ALFA: confere pela soma do mês contra a linha &quot;ALFA Mercado Pago&quot; do último dia</>}
        {l.conferencia.regua === "cartao" && <> · compra no cartão: a planilha lança no vencimento da fatura</>}
        {!!l.conferencia.diferenca_cents && (
          <>
            {" "}
            · casou com {Math.abs(l.conferencia.diferenca_cents)} {Math.abs(l.conferencia.diferenca_cents) === 1 ? "centavo" : "centavos"} de diferença
            (banco {reais(l.valor_cents)} × planilha {reais(l.valor_cents - l.conferencia.diferenca_cents)})
          </>
        )}
      </Campo>
      {l.conferencia.par_ids.length > 0 && (
        <Campo nome="Par">
          <Citadas ids={l.conferencia.par_ids} vizinhas={vizinhas} ano={ano} />
        </Campo>
      )}
      {l.conferencia.lancamento && (
        <Campo nome="Lançamento no hub">
          {STATUS_DO_LANCAMENTO[l.conferencia.lancamento.status]}
          {l.conferencia.lancamento.tipo && <> · {l.conferencia.lancamento.tipo}</>} · criado em {quando(l.conferencia.lancamento.criado_em)}
          {l.conferencia.lancamento.tem_comprovante ? " · com comprovante" : " · sem comprovante"}
          {l.conferencia.lancamento.captacao && <> · captação {l.conferencia.lancamento.captacao}</>}
          {l.conferencia.lancamento.tem_caso && " · ligado a caso"}
        </Campo>
      )}
      {l.grupo && <ComoFoiLido g={l.grupo} />}
      {l.agregada && <Campo nome="Pessoal">Soma do mês de uma conta de pessoal (nunca o salário de uma pessoa).</Campo>}
      <Campo nome="Código">
        <span className="font-mono break-all">{l.id}</span>
      </Campo>
    </dl>
  );
}

/** 2.3.0: de onde veio cada parte da linha do grupo (o texto da mensagem nunca vem). */
function ComoFoiLido({ g }: { g: LeituraDoGrupo }) {
  const de = (tipo: string, chave: string | null) => (chave ? (DE_ONDE[tipo]?.[chave] ?? chave) : null);
  return (
    <>
      <Campo nome="Como foi lido">
        {LIDO_POR[g.lido_por]} · {CONFIANCA_DO_GRUPO[g.confianca].texto.toLowerCase()}: {CONFIANCA_DO_GRUPO[g.confianca].explica}
        {g.valores_divergem && " · texto e IA deram valores diferentes; vale o do texto"}
        {g.valor_sem_rs && " · o valor veio de um número sem “R$”"}
      </Campo>
      <Campo nome="Comprovante">
        {g.tem_comprovante ? (de("comprovante", g.comprovante) ?? "sim") : "sem comprovante"}
        {g.leitura_ia && g.leitura_ia !== "nao_se_aplica" && <> · IA: {de("leitura_ia", g.leitura_ia)}</>}
        {g.tambem_no_banco && " · já ligado a um lançamento do banco no hub (o valor do banco não vem)"}
      </Campo>
      {(g.direcao_de || g.data_de || g.pessoa_de || g.banco_de || g.caso_de) && (
        <Campo nome="De onde veio">
          {[
            g.direcao_de && `entrada/saída: ${de("direcao", g.direcao_de)}`,
            g.data_de && `dia: ${de("data", g.data_de)}`,
            g.pessoa_de && `nome: ${de("pessoa", g.pessoa_de)}`,
            g.banco_de && `banco: ${de("banco", g.banco_de)}`,
            g.caso_de && `caso: ${de("caso", g.caso_de)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Campo>
      )}
      {g.banco_da_outra_ponta && <Campo nome="Banco da outra ponta">{g.banco_da_outra_ponta}</Campo>}
      {g.mes_de_referencia && <Campo nome="Mês de referência">{mesPorExtenso(g.mes_de_referencia)} (competência escrita na mensagem, não o dia do caixa)</Campo>}
      {g.no_hub === false && <Campo nome="Livro do grupo">A mensagem já saiu do hub (poda de 30 dias); a linha vem do livro do grupo, na VPS.</Campo>}
    </>
  );
}

function Campo({ nome, children }: { nome: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="font-semibold text-fraco">{nome}</dt>
      <dd className="mb-1 min-w-0 break-words text-texto sm:mb-0">{children}</dd>
    </>
  );
}

function Citadas({ ids, vizinhas, ano }: { ids: string[]; vizinhas: Map<string, LinhaDoExtrato>; ano: string }) {
  return (
    <>
      {ids.map((id, i) => {
        const o = vizinhas.get(id);
        return (
          <span key={id}>
            {i > 0 && "; "}
            <a href={`/extrato?q=${encodeURIComponent(id)}&periodo=tudo#${id}`} className="font-semibold text-marca underline underline-offset-2">
              {o ? `${o.descricao} de ${dia(o.data_no_caixa, ano)} (${FONTE[o.fonte]}, ${reais(o.valor_cents)})` : id}
            </a>
          </span>
        );
      })}
    </>
  );
}
