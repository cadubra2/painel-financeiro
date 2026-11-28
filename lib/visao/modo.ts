import type { Tom } from "@/components/ui";
import type { ConfiancaDoGrupo, LeituraDoGrupo, LidoPor, Visao } from "./tipos";

/**
 * Modo "só o grupo" (18/10; contrato 2.3.0, coletor v12 com FONTE_DO_PAINEL=grupo). As telas
 * mostram SÓ o que veio do grupo do Financeiro. A troca de modo é feita na VPS, no coletor: o painel não tem
 * botão nem link para isso, e mostra o modo do último retrato que chegou.
 */

export function soOGrupo(v: Visao): boolean {
  return v.modo === "grupo";
}

/** O grupo não sabe o que falta receber nem o que está na planilha: essas abas só existem no modo completo. */
export const ABAS_SO_DO_COMPLETO = ["/diferencas", "/a-receber"] as const;

export const FAIXA_DO_GRUPO = {
  titulo: "Fonte: só o grupo do Financeiro",
  texto:
    "Os números mostram só o que a equipe postou no grupo do WhatsApp do Financeiro: sem banco, sem planilha, sem saldo e sem a receber. Não há link para o modo completo: a troca é feita na VPS, no coletor.",
} as const;

/** Quem tenta abrir uma aba do modo completo (endereço guardado, link antigo). */
export const SO_NO_MODO_COMPLETO =
  "Só no modo completo. Agora o painel lê só o grupo do Financeiro, que não traz esta informação. A troca de modo é feita na VPS, no coletor.";

export const LIDO_POR: Record<LidoPor, string> = {
  texto: "Tirado do texto",
  ia: "Lido pela IA",
  texto_e_ia: "Texto e IA concordam",
  nenhum: "Valor não lido",
};

export const CONFIANCA_DO_GRUPO: Record<ConfiancaDoGrupo, { texto: string; tom: Tom; explica: string }> = {
  alta: { texto: "Confiança alta", tom: "bom", explica: "o texto e a IA dão o mesmo valor, e a data do comprovante bate com a da mensagem" },
  media: { texto: "Confiança média", tom: "info", explica: "só um dos dois leu: o texto da mensagem ou a IA no comprovante" },
  baixa: { texto: "Confiança baixa", tom: "atencao", explica: "texto e IA divergem, o valor veio sem “R$” ou não há comprovante" },
};

export interface SeloDoGrupo {
  texto: string;
  tom: Tom;
  titulo?: string;
}

/** Os selos de uma linha do grupo, na ordem da tela: como foi lido, confiança e os alertas. */
export function selosDoGrupo(g: LeituraDoGrupo): SeloDoGrupo[] {
  const c = CONFIANCA_DO_GRUPO[g.confianca];
  const selos: SeloDoGrupo[] = [
    { texto: LIDO_POR[g.lido_por], tom: g.lido_por === "texto_e_ia" ? "bom" : "neutro" },
    { texto: c.texto, tom: c.tom, titulo: c.explica },
  ];
  if (g.valores_divergem) selos.push({ texto: "Valores divergem", tom: "atencao", titulo: "O texto e a IA deram valores diferentes; vale o do texto." });
  if (g.valor_sem_rs) selos.push({ texto: "Valor sem R$", tom: "atencao", titulo: "O valor veio de um número da legenda, sem “R$”." });
  if (!g.tem_comprovante) selos.push({ texto: "Sem comprovante", tom: "atencao" });
  if (g.tambem_no_banco) selos.push({ texto: "Já apareceu no banco", tom: "info", titulo: "A conciliação do hub já ligou esta mensagem a um lançamento do banco." });
  if (g.pessoa_de === "palpite_do_texto") selos.push({ texto: "Nome a conferir", tom: "atencao", titulo: "O nome é um palpite tirado do texto da mensagem." });
  return selos;
}

/** Os detalhes de como a linha foi lida, para a linha aberta do Extrato. */
export const DE_ONDE: Record<string, Record<string, string>> = {
  direcao: {
    tipo_escrito: "“Receita” ou “Despesa” escrito na mensagem",
    palavra_de_entrada: "palavra de entrada na mensagem (ALFA, êxito, parcela, consulta…)",
    ia_recebedor_escritorio: "a IA viu o escritório recebendo no comprovante",
    ia_pagador_escritorio: "a IA viu o escritório pagando no comprovante",
    lancamento_do_hub: "o lançamento ligado no hub",
  },
  data: {
    mensagem: "o dia em que foi postado no grupo (não o do pagamento)",
    comprovante: "o dia lido no comprovante",
  },
  pessoa: {
    ia_no_comprovante: "lido pela IA no comprovante",
    lancamento_com_contato: "o contato ligado no hub",
    palpite_do_texto: "palpite tirado do texto: conferir",
  },
  banco: { ia: "lido pela IA", texto: "escrito na mensagem", alfa: "linha ALFA (cartão do Mercado Pago)" },
  caso: { lancamento: "ligado no hub", contato_com_um_caso: "palpite: o contato tem um caso só" },
  leitura_ia: {
    lida: "lido",
    falhou: "a leitura falhou",
    pulada: "pulado",
    pendente: "na fila",
    nao_se_aplica: "não se aplica",
  },
  comprovante: { imagem: "imagem", pdf: "PDF", outro: "outro arquivo", ausente: "existe no grupo, mas o arquivo não chegou ao hub" },
};

export const LEITURA_IA: Record<"ok" | "lendo" | "parada", { texto: string; tom: Tom }> = {
  ok: { texto: "Em dia", tom: "bom" },
  lendo: { texto: "Lendo", tom: "info" },
  parada: { texto: "Parada", tom: "ruim" },
};

export const MOTIVO_FORA_DO_EXTRATO: Record<"sem_valor" | "direcao_desconhecida", string> = {
  sem_valor: "comprovante sem valor (a IA ainda não leu)",
  direcao_desconhecida: "valor sem dizer se é entrada ou saída",
};
