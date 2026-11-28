/**
 * Regras do Painel do Financeiro — porta única.
 *
 *   import { analisar, deRetrato } from "@/lib/regras";
 *   const analise = analisar(deRetrato(retrato));
 *
 * Tudo aqui é função pura: sem rede, sem banco, sem relógio (o "hoje" vem do
 * `gerado_em` do retrato, no dia no fuso do escritório). Nada escreve em lugar nenhum.
 */
import { oQueMelhorar } from "./o-que-melhorar";
import { hojeDe, quemCobrar, type OpcoesDasRegras } from "./quem-cobrar";
import type { Analise, EntradaDasRegras } from "./tipos";

export function analisar(entrada: EntradaDasRegras, op?: OpcoesDasRegras): Analise {
  const hoje = hojeDe(entrada, op);
  const fila = quemCobrar(entrada, { ...op, hoje });
  return { hoje, quem_cobrar: fila, o_que_melhorar: oQueMelhorar(entrada, { ...op, hoje, fila }) };
}

export * from "./tipos";
export { quemCobrar, chanceDeReceber, pontuacao, prioridadeDe, hojeDe, type OpcoesDasRegras } from "./quem-cobrar";
export { comoAgir, etapaPorAtraso, CUIDADO_PADRAO, type SituacaoDaCobranca } from "./regua";
export { oQueMelhorar, possiveisDobras, alertasDeFontes, inadimplencia, prazoMedio } from "./o-que-melhorar";
export { PARAMETROS_PADRAO, FERIADOS_PADRAO, comParametros, type Parametros } from "./parametros";
export { reais, porcento } from "./dinheiro";
export { dataNoFuso, ddmm } from "./datas";
export { deRetrato, confiancaDoItem, VERSAO_SUPORTADA, type Retrato, type RetratoV1, type OpcoesDoTradutor } from "./de-retrato";
export { fonteDeDespesas, alertasDeAvisos } from "./o-que-melhorar";
export { PESO_DA_CONFIANCA } from "./quem-cobrar";
