import { TabelaDoExtrato } from "@/components/TabelaDoExtrato";
import { dia } from "@/lib/formato";
import { carregarPainel } from "@/lib/painel/dados";
import { lerFiltros, nomeDaCategoria, opcoes, periodoDe } from "@/lib/visao/contas";
import { linhasDoPeriodo } from "@/lib/visao/extrato-tabela";
import { soOGrupo } from "@/lib/visao/modo";
import { tituloDaTela } from "@/lib/visao/periodo-da-tela";
import { FONTE } from "@/lib/visao/rotulos";
import type { FonteDaLinha, LinhaDoExtrato } from "@/lib/visao/tipos";

export const dynamic = "force-dynamic";

/**
 * Extrato em tabela (versão 2, 18/11/2026). O servidor escolhe as linhas do PERÍODO (os chips trocam de período pelo
 * endereço); busca, filtros, ordem e páginas correm no aparelho (components/TabelaDoExtrato.tsx), com a mesma regra
 * de filtro de antes. Os links das outras abas (?direcao=…&soma=…&distribuicao=…) continuam abrindo já filtrado.
 */
export default async function Extrato({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { visao: v } = await carregarPainel();
  const f = lerFiltros(v, await searchParams);
  const linhas = linhasDoPeriodo(v, f).sort((a, b) => b.data_no_caixa.localeCompare(a.data_no_caixa));
  const periodo = f.periodo === "livre" ? { de: f.de, ate: f.ate, rotulo: `de ${dia(f.de, "x")} a ${dia(f.ate, "x")}` } : periodoDe(v, f.periodo);
  const grupo = soOGrupo(v);

  // Par e possível dobra que caem fora do período: vão junto, só para a descrição.
  const noPeriodo = new Set(linhas.map((l) => l.id));
  const citadas = new Set(linhas.flatMap((l) => [...l.conferencia.par_ids, ...l.possivel_dobra_com]).filter((id) => !noPeriodo.has(id)));
  const vizinhas: Record<string, LinhaDoExtrato> = {};
  for (const l of v.extrato) if (citadas.has(l.id)) vizinhas[l.id] = l;

  const presentes = new Set(v.extrato.map((l) => l.fonte));

  return (
    <TabelaDoExtrato
      // Outro período = outras linhas: a tabela recomeça (filtros vêm do endereço novo).
      key={`${f.periodo}|${f.de}|${f.ate}`}
      d={{
        linhas,
        vizinhas,
        filtros: f,
        periodo: periodo.rotulo,
        ano: v.hoje.slice(0, 4),
        grupo,
        fontes: (Object.keys(FONTE) as FonteDaLinha[]).filter((k) => presentes.has(k)),
        categorias: opcoes(v, nomeDaCategoria),
        advogados: opcoes(v, (l) => l.caso?.advogado),
        areas: opcoes(v, (l) => l.caso?.area),
        temGrupo: v.extrato.some((l) => l.grupo !== null),
      }}
      cabecalho={
        <section className="mt-6">
          <h2 className="text-lg font-semibold text-texto">{tituloDaTela("Extrato", v, periodo)}</h2>
          <p className="mt-1 text-sm text-fraco">
            {grupo
              ? "Cada linha postada no grupo do Financeiro, com o selo de como foi lida (texto ou IA) e quanto confiar nela. Os totais acompanham os filtros. Riscadas = fora da soma; toque na descrição para ver o motivo."
              : "Toda transação de todas as fontes numa lista só, conferida ou não. Os totais acompanham os filtros. Riscadas = fora da soma; toque na descrição para ver o motivo e tudo o que se sabe da linha."}
          </p>
        </section>
      }
    />
  );
}
