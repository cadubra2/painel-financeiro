/**
 * Régua de cobrança — "como agir" com um cliente que deve.
 *
 * Princípios (escritório de advocacia):
 * - A cobrança é SUGESTÃO para uma pessoa fazer; o painel não manda nada.
 * - Código de Ética e Disciplina da OAB + CDC art. 42: nunca expor, ameaçar ou
 *   constranger o cliente; conversa reservada, só com o próprio cliente, em dia
 *   útil e horário comercial; nada de protesto de fatura de honorários nem de
 *   "negativar"; cobrança JUDICIAL de honorários só depois de o advogado
 *   renunciar ao mandato — por isso é decisão do sócio, nunca automática.
 * - Uma cobrança por vez: pelo menos N dias entre um contato e outro.
 * - Caso ainda em andamento: da negociação em diante, quem conversa é o
 *   advogado do caso (a relação vale mais que a parcela).
 */
import { ddmm, proximoDiaUtil, quandoTexto, somarDias } from "./datas";
import { reais } from "./dinheiro";
import { PARAMETROS_PADRAO, type Parametros } from "./parametros";
import type { Acao, Canal, DataISO, EtapaDaRegua, QuemAge } from "./tipos";

/** O que a régua precisa saber de UM cliente (já somado entre as parcelas dele). */
export interface SituacaoDaCobranca {
  /** Maior atraso entre as parcelas em aberto (> 0 vencido; ≤ 0 vence em |n| dias). */
  maior_atraso_dias: number;
  total_em_aberto_centavos: number;
  vencido_centavos: number;
  esperado_centavos: number;
  caso_em_andamento: boolean;
  ultimo_contato_cobranca: DataISO | null;
  contatos_de_cobranca: number | null;
  promessa_de_pagamento: DataISO | null;
  em_acordo: boolean;
  /**
   * A dívida não é certa (cruzamento do coletor): conferir antes de falar com o cliente.
   * 'provavel' = contrato sem entrada ligada; 'palpite' = consulta/pagamento que pode já ter entrado.
   * Opcional: ausente = dívida certa.
   */
  conferir?: "provavel" | "palpite" | null;
}

export const CUIDADO_PADRAO =
  "Fale só com o próprio cliente, em particular, com educação e sem ameaça; não proteste, não negative e não exponha ninguém.";

const CUIDADO_JURIDICO =
  "Cobrança judicial de honorários exige renunciar antes ao mandato, então é decisão do sócio; até lá, nada de protesto, negativação ou exposição.";

const CUIDADO_CONFERIR =
  "Não fale de dívida com o cliente enquanto não tiver certeza de que ela existe: cobrar quem já pagou constrange e gera reclamação.";

const TITULOS: Record<EtapaDaRegua, string> = {
  lembrete_antes: "Lembrete antes do vencimento",
  lembrete_1: "1º lembrete",
  lembrete_2: "2º lembrete",
  ligar: "Ligar",
  negociar: "Negociar",
  socio: "Conversa com o sócio",
  decidir_juridico: "Sócio decide: acordo final ou jurídico",
  aguardar_promessa: "Aguardar a promessa",
  acompanhar_acordo: "Acompanhar o acordo",
  conferir: "Conferir antes de cobrar",
  parar: "Parar e avaliar baixa",
};

/** Ordem de escalada (para "promessa quebrada sobe um degrau"). */
const ORDEM: EtapaDaRegua[] = [
  "lembrete_antes", "lembrete_1", "lembrete_2", "ligar", "negociar", "socio", "decidir_juridico",
];

export function etapaPorAtraso(atraso: number, p: Parametros = PARAMETROS_PADRAO): EtapaDaRegua | null {
  const r = p.regua;
  if (atraso <= 0) return -atraso <= r.lembrete_antes_dias ? "lembrete_antes" : null;
  if (atraso <= r.lembrete_1_ate) return "lembrete_1";
  if (atraso <= r.lembrete_2_ate) return "lembrete_2";
  if (atraso <= r.ligar_ate) return "ligar";
  if (atraso <= r.negociar_ate) return "negociar";
  if (atraso <= r.socio_ate) return "socio";
  return "decidir_juridico";
}

function subir(e: EtapaDaRegua): EtapaDaRegua {
  const i = ORDEM.indexOf(e);
  return i < 0 ? e : (ORDEM[Math.min(i + 1, ORDEM.length - 1)] as EtapaDaRegua);
}

function quemECanal(e: EtapaDaRegua, casoEmAndamento: boolean): { quem: QuemAge; canal: Canal } {
  switch (e) {
    case "lembrete_antes":
    case "lembrete_1":
    case "lembrete_2":
      return { quem: "financeiro", canal: "whatsapp" };
    case "ligar":
    case "aguardar_promessa":
      return { quem: "financeiro", canal: "ligacao" };
    case "negociar":
    case "acompanhar_acordo":
      return { quem: casoEmAndamento ? "advogado_do_caso" : "financeiro", canal: "ligacao" };
    case "socio":
      return { quem: casoEmAndamento ? "advogado_do_caso" : "socio", canal: "reuniao" };
    case "decidir_juridico":
      return { quem: "socio", canal: "carta" };
    case "conferir":
      return { quem: casoEmAndamento ? "advogado_do_caso" : "financeiro", canal: "nenhum" };
    case "parar":
      return { quem: "socio", canal: "nenhum" };
  }
}

function venceEm(n: number): string {
  if (n <= 0) return "vence hoje";
  if (n === 1) return "vence amanhã";
  return `vence em ${n} dias`;
}

function frase(e: EtapaDaRegua, s: SituacaoDaCobranca, quem: QuemAge): string {
  const vencido = reais(s.vencido_centavos);
  const aberto = reais(s.total_em_aberto_centavos);
  const pessoa = quem === "advogado_do_caso" ? "Peça ao advogado do caso para" : quem === "socio" ? "Peça ao sócio para" : "";
  const comPessoa = (verbo: string, resto: string) =>
    pessoa ? `${pessoa} ${verbo} ${resto}` : `${verbo[0]!.toUpperCase()}${verbo.slice(1)} ${resto}`;
  switch (e) {
    case "lembrete_antes":
      return `Mande um lembrete cordial pelo WhatsApp com o Pix ou boleto, porque ${aberto} ${venceEm(-s.maior_atraso_dias)}.`;
    case "lembrete_1":
      return `Mande uma mensagem gentil pelo WhatsApp lembrando o valor de ${vencido} e reenviando o Pix, como quem ajuda a não esquecer.`;
    case "lembrete_2":
      return `Mande a segunda mensagem perguntando se houve alguma dificuldade com o pagamento de ${vencido} e oferecendo nova data.`;
    case "ligar":
      return `Ligue para o cliente em horário comercial, lembre com gentileza o valor de ${vencido} e combine uma data para pagar.`;
    case "negociar":
      return comPessoa("propor", `ao cliente um parcelamento ou nova data para ${vencido} e registrar o combinado por escrito.`);
    case "socio":
      return comPessoa("conversar", `pessoalmente com o cliente sobre ${vencido} e fazer uma última proposta de acordo por escrito.`);
    case "decidir_juridico":
      return `Leve ao sócio a decisão entre um acordo final e a cobrança judicial dos ${vencido}, com o histórico dos contatos em mãos.`;
    case "aguardar_promessa":
      return `Aguarde o pagamento prometido para ${ddmm(s.promessa_de_pagamento ?? "")} e, se não entrar, ligue no dia útil seguinte.`;
    case "acompanhar_acordo":
      return comPessoa("conferir", `se as parcelas do acordo estão entrando e avisar o cliente com um dia de antecedência de cada uma.`);
    case "conferir":
      return s.conferir === "palpite"
        ? `Confira no extrato e na planilha se os ${aberto} já entraram antes de falar com o cliente.`
        : comPessoa("confirmar", `como o contrato combinou a entrada e as parcelas dos ${aberto} antes de qualquer cobrança.`);
    case "parar":
      return `Pare de cobrar e leve ao sócio a baixa dos ${aberto}, porque o custo de seguir cobrando já passa do que se espera receber.`;
  }
}

/**
 * Decide a ação para um cliente. Pura: mesma situação + mesmo `hoje` = mesma ação.
 * Retorna null quando não há nada a fazer (valor longe de vencer, ou zerado).
 */
export function comoAgir(
  s: SituacaoDaCobranca,
  hoje: DataISO,
  p: Parametros = PARAMETROS_PADRAO,
): Acao | null {
  if (s.total_em_aberto_centavos <= 0) return null;
  const porAtraso = etapaPorAtraso(s.maior_atraso_dias, p);
  if (porAtraso === null) return null;

  let etapa: EtapaDaRegua = porAtraso;
  let aPartirDe: DataISO = hoje;

  // Parar: muito velho, ou velho e pequeno demais para valer a cobrança.
  const atraso = s.maior_atraso_dias;
  const muitoVelho = atraso > p.parar.atraso_maximo_dias;
  const velhoEPequeno = atraso > p.parar.atraso_acima_dias && s.esperado_centavos < p.parar.esperado_abaixo_centavos;

  if (s.conferir) {
    // Antes de qualquer contato: cobrar quem já pagou é constrangimento.
    etapa = "conferir";
  } else if (muitoVelho || velhoEPequeno) {
    etapa = "parar";
  } else if (s.em_acordo) {
    etapa = "acompanhar_acordo";
  } else if (s.promessa_de_pagamento && s.promessa_de_pagamento >= hoje) {
    etapa = "aguardar_promessa";
    aPartirDe = somarDias(s.promessa_de_pagamento, 1);
  } else {
    // Promessa quebrada: sobe um degrau (no mínimo, ligar).
    if (s.promessa_de_pagamento && s.promessa_de_pagamento < hoje) {
      etapa = subir(etapa);
      if (ORDEM.indexOf(etapa) < ORDEM.indexOf("ligar")) etapa = "ligar";
    }
    // Nunca ninguém falou com o cliente e a dívida já é velha: o primeiro contato é uma ligação,
    // não uma proposta de acordo nem o sócio.
    if (s.contatos_de_cobranca === 0 && ORDEM.indexOf(etapa) > ORDEM.indexOf("ligar") && etapa !== "decidir_juridico") {
      etapa = "ligar";
    }
  }

  // Intervalo mínimo entre contatos (não vale para "parar"/"conferir", que não contatam ninguém).
  if (etapa !== "parar" && etapa !== "conferir" && s.ultimo_contato_cobranca) {
    const proximo = somarDias(s.ultimo_contato_cobranca, p.intervalo_minimo_entre_contatos_dias);
    if (proximo > aPartirDe) aPartirDe = proximo;
  }

  const quando = proximoDiaUtil(aPartirDe < hoje ? hoje : aPartirDe, p.feriados);
  const { quem, canal } = quemECanal(etapa, s.caso_em_andamento);

  return {
    etapa,
    titulo: TITULOS[etapa],
    frase: frase(etapa, s, quem),
    quem,
    canal,
    quando,
    quando_texto: quandoTexto(quando, hoje),
    cuidado:
      etapa === "decidir_juridico" || etapa === "parar"
        ? CUIDADO_JURIDICO
        : etapa === "conferir"
          ? CUIDADO_CONFERIR
          : CUIDADO_PADRAO,
  };
}

