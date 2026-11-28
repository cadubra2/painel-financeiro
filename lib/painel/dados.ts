import "server-only";
import { cache } from "react";
import exemplo from "@/exemplo/retrato.exemplo-2.5.json";
import { lerGuardados, type RetratoGuardado } from "@/lib/retrato/guarda";
import { validarRetrato } from "@/lib/retrato/validar";
import { exigirAcesso, type Acesso } from "@/lib/sessao";
import { paraVisao, type Visao } from "@/lib/visao";

export interface Painel {
  acesso: Acesso;
  visao: Visao;
  /** "exemplo" = dados FALSOS (ainda não chegou retrato, ou modo demonstração). */
  origem: "guardado" | "exemplo";
  recebido_em: string | null;
  /** Havia retrato guardado mais novo que não passou na validação (o painel mostra o anterior). */
  recusado: string | null;
}

/** Visão já montada por retrato guardado: validar e traduzir alguns MB a cada tela seria desperdício. */
let ultima: { chave: string; visao: Visao } | null = null;

function visaoDo(g: RetratoGuardado): { ok: true; visao: Visao } | { ok: false; motivo: string } {
  const chave = `${g.gerado_em}|${g.recebido_em}`;
  if (ultima?.chave === chave) return { ok: true, visao: ultima.visao };
  const v = validarRetrato(g.retrato);
  if (!v.ok) return v;
  const visao = paraVisao(v);
  ultima = { chave, visao };
  return { ok: true, visao };
}

/** Toda tela passa por aqui: o acesso é conferido ANTES de ler qualquer dado. */
export const carregarPainel = cache(async (): Promise<Painel> => {
  const acesso = await exigirAcesso();

  let recusado: string | null = null;
  if (!acesso.demonstracao) {
    // O mais novo que passa: na virada do coletor (1.x → 2.0, ou a volta) fica valendo o último que chegou.
    for (const g of await lerGuardados()) {
      const r = visaoDo(g);
      if (r.ok) return { acesso, visao: r.visao, origem: "guardado", recebido_em: g.recebido_em, recusado };
      recusado ??= r.motivo;
    }
  }

  const v = validarRetrato(exemplo);
  if (!v.ok) throw new Error(`O exemplo do painel não passa na validação: ${v.motivo}`);
  return { acesso, visao: paraVisao(v), origem: "exemplo", recebido_em: null, recusado };
});
