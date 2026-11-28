import { DA_PLANILHA } from "./regua-da-planilha";
import type { ComoEhDistribuicao, LinhaDoExtrato } from "./tipos";

/**
 * DISTRIBUIÇÃO AOS SÓCIOS (18/11/2026). Os 3 Pix de 09/11 da conta do Mercado Pago foram a divisão
 * de lucro entre os sócios: não é despesa. A linha continua no extrato e na soma do banco (o dinheiro saiu da conta),
 * mas fica FORA do "Saiu" e do resultado do mês, e aparece à parte.
 *
 * A mesma régua dos dois lados, para nada contar em dobro nem trocar de lado:
 * - banco: o coletor (v17, contrato 2.5.0) marca a saída cujo RECEBEDOR é um sócio — pelo hash do documento
 *   (`documento`) ou, sem ele, pelo nome completo configurado na VPS (`nome`);
 * - planilha: a categoria (plano/conta) de dividendos / distribuição / divisão de lucro (`categoria`);
 * - par banco × planilha: a CATEGORIA DA PLANILHA MANDA quando existe. O Pix a um sócio lançado como "Reembolso" é
 *   despesa; o Pix sem marca lançado como "Distribuição de lucros" é distribuição. Sem categoria, vale a marca do banco.
 *
 * Só saídas. A ENTRADA com categoria de dividendos continua fora do painel (decisão de 16/10, `ehDividendo`).
 */
export const CATEGORIA_DE_DISTRIBUICAO =
  /dividend|distribui[cç][aã]o\s+(de\s+lucros?|aos\s+s[oó]cios|dos\s+s[oó]cios|entre\s+(os\s+)?s[oó]cios)|divis[aã]o\s+de\s+lucros?|lucros?\s+distribu/i;

/** O texto da categoria (plano e conta). Na planilha, a frase da linha também (é "conta · tipo"). */
function textosDaCategoria(l: LinhaDoExtrato): string[] {
  const t = [l.categoria?.plano, l.categoria?.conta].filter((x): x is string => !!x && x.trim() !== "");
  if (DA_PLANILHA.has(l.fonte) && t.length > 0) t.push(l.descricao);
  return t;
}

const temCategoria = (l: LinhaDoExtrato) => textosDaCategoria(l).length > 0;
const categoriaDiz = (l: LinhaDoExtrato) => textosDaCategoria(l).some((t) => CATEGORIA_DE_DISTRIBUICAO.test(t));

/** A frase da tela: como a linha foi reconhecida (sem nome nem documento). */
export const COMO_EH_DISTRIBUICAO: Record<ComoEhDistribuicao, string> = {
  documento: "Reconhecida pelo documento do recebedor (um sócio).",
  nome: "Reconhecida pelo nome do recebedor (um sócio).",
  categoria: "Reconhecida pela categoria da planilha.",
};

export function ehDistribuicao(l: LinhaDoExtrato): boolean {
  return l.direcao === "saida" && !!l.distribuicao;
}

/**
 * Marca cada saída que é distribuição aos sócios (`distribuicao`), com a régua acima. Roda depois da régua da
 * planilha (precisa dos pares). A marca do coletor que a planilha contradiz é apagada.
 */
export function marcarDistribuicao(extrato: LinhaDoExtrato[]): LinhaDoExtrato[] {
  const porId = new Map(extrato.map((l) => [l.id, l] as const));
  const doColetor = (l: LinhaDoExtrato): ComoEhDistribuicao | null => (l.distribuicao === "documento" || l.distribuicao === "nome" ? l.distribuicao : null);

  const decidir = (l: LinhaDoExtrato): ComoEhDistribuicao | null => {
    if (l.direcao !== "saida") return null;
    const pares = l.conferencia.par_ids.map((id) => porId.get(id)).filter((p): p is LinhaDoExtrato => !!p && p.direcao === "saida");
    if (DA_PLANILHA.has(l.fonte)) {
      if (temCategoria(l)) {
        if (!categoriaDiz(l)) return null;
        return pares.some((p) => doColetor(p) === "documento") ? "documento" : "categoria";
      }
      return pares.map(doColetor).find((x) => x !== null) ?? null;
    }
    // Banco: a categoria da planilha casada (ou herdada pelo coletor) manda.
    const comCategoria = [l, ...pares.filter((p) => DA_PLANILHA.has(p.fonte))].filter(temCategoria);
    const marca = doColetor(l);
    if (comCategoria.length > 0) {
      if (!comCategoria.some(categoriaDiz)) return null;
      return marca === "documento" ? "documento" : "categoria";
    }
    return marca;
  };

  return extrato.map((l) => {
    const d = decidir(l);
    if ((l.distribuicao ?? null) === d) return l;
    return { ...l, distribuicao: d };
  });
}
