import type { RetratoValido } from "@/lib/retrato/validar";
import { deRetrato1x } from "./de-1x";
import { deRetrato2x } from "./de-2x";
import { CATEGORIA_DE_DISTRIBUICAO, marcarDistribuicao } from "./distribuicao";
import { contarUmaVez } from "./mesmo-dinheiro";
import { aplicarRegua } from "./regua-da-planilha";
import { BB_NAO_USADO_DESDE } from "./rotulos";
import type { LinhaDoExtrato, Visao } from "./tipos";

export type * from "./tipos";

/**
 * Decisão da gestão (16/10/2026, INVENTARIO-DAS-FONTES.md): dividendos NÃO aparecem no painel. O coletor já não
 * manda a aba "9. Dividendos"; esta é a segunda trava, para a ENTRADA que vier com essa categoria por outro caminho.
 * A SAÍDA mudou em 18/11/2026: a divisão de lucro aparece à parte, como "Distribuição aos sócios"
 * (distribuicao.ts), fora do "Saiu" e do resultado — não some mais, senão o par com o banco se perde.
 */
export function ehDividendo(l: LinhaDoExtrato): boolean {
  return l.direcao === "entrada" && [l.categoria?.plano, l.categoria?.conta, l.descricao].some((t) => !!t && CATEGORIA_DE_DISTRIBUICAO.test(t));
}

/** O retrato validado, de qualquer versão aceita, na forma que as telas leem. */
export function paraVisao(v: RetratoValido): Visao {
  const visao = v.maior === 2 ? deRetrato2x(v.retrato) : deRetrato1x(v.retrato);
  const extrato = aplicarRegua(contarUmaVez(visao.extrato.filter((l) => !ehDividendo(l)), visao.parametros.mercado_pago_desde), visao.hoje);
  return semPedirOBB({ ...visao, extrato: marcarDistribuicao(extrato) });
}

/**
 * Desde outubro de 2026 o escritório não usa o Banco do Brasil (16/10): sai o aviso do coletor para ligar o
 * BB no Pluggy, e a fonte diz que ele não é mais usado.
 */
function semPedirOBB(v: Visao): Visao {
  if (v.hoje < BB_NAO_USADO_DESDE) return v;
  return {
    ...v,
    lacunas: v.lacunas.filter((x) => x.codigo !== "banco_do_brasil_fora_do_pluggy"),
    fontes: v.fontes.map((f) =>
      f.id === "banco_do_brasil" ? { ...f, observacao: "Não é mais usado desde outubro de 2026. Até setembro, só aparece pela planilha." } : f,
    ),
  };
}
