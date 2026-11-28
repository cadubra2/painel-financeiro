/**
 * Entrada de mentira para os testes. Nomes, valores e ids INVENTADOS —
 * nenhum dado real de cliente pode entrar aqui.
 * Hoje = quinta, 15/10/2026 (fuso do escritório).
 */
import type { EntradaDasRegras, Movimento, Recebivel } from "../tipos";

export const HOJE = "2026-10-15";

const r = (x: Partial<Recebivel> & Pick<Recebivel, "id" | "cliente_id" | "valor_centavos">): Recebivel => ({
  cliente_nome: `Cliente ${x.cliente_id.toUpperCase()}`,
  origem: "contrato",
  vencimento: null,
  ...x,
});

const m = (x: Partial<Movimento> & Pick<Movimento, "id" | "data" | "valor_centavos">): Movimento => ({
  tipo: "saida",
  fonte: "planilha",
  estado: "confirmado",
  ...x,
});

export function entradaFalsa(): EntradaDasRegras {
  return {
    gerado_em: "2026-10-15T23:00:00-03:00",
    recebiveis: [
      // Ana: 2 parcelas, uma vencida há 25 dias, outra há 5 → negociar
      r({ id: "rec-a1", cliente_id: "ana", cliente_nome: "Ana Fictícia", valor_centavos: 150_000, vencimento: "2026-09-20", area: "Previdenciário", tem_contrato_assinado: true }),
      r({ id: "rec-a2", cliente_id: "ana", cliente_nome: "Ana Fictícia", valor_centavos: 150_000, vencimento: "2026-10-10", area: "Previdenciário", tem_contrato_assinado: true }),
      // Diego: vencida há 2 dias → 1º lembrete
      r({ id: "rec-b1", cliente_id: "diego", cliente_nome: "Diego Inventado", valor_centavos: 80_000, vencimento: "2026-10-13", telefone_final: "1234" }),
      // Carla: vence em 2 dias → lembrete antes
      r({ id: "rec-c1", cliente_id: "carla", cliente_nome: "Carla Exemplo", valor_centavos: 50_000, vencimento: "2026-10-17" }),
      // Davi: vence em 20 dias → fora da fila, mas conta no "a receber 30 dias"
      r({ id: "rec-d1", cliente_id: "davi", cliente_nome: "Davi Teste", valor_centavos: 200_000, vencimento: "2026-11-04" }),
      // Eva: consulta não paga há 200 dias, R$ 150 → parar
      r({ id: "rec-e1", cliente_id: "eva", cliente_nome: "Eva Modelo", origem: "consulta", valor_centavos: 15_000, vencimento: "2026-03-29" }),
      // Fábio: 120 dias, valor alto, caso em andamento → sócio decide
      r({ id: "rec-f1", cliente_id: "fabio", cliente_nome: "Fábio Falso", valor_centavos: 500_000, vencimento: "2026-06-17", caso_em_andamento: true, contatos_de_cobranca: 4 }),
      // Gil: quitado com 5 dias de atraso (prazo médio) e já pagou → histórico a favor
      r({ id: "rec-g1", cliente_id: "gil", cliente_nome: "Gil Simulado", valor_centavos: 100_000, pago_centavos: 100_000, vencimento: "2026-09-01", pago_em: "2026-09-06" }),
      // Gil: quitado no dia
      r({ id: "rec-g2", cliente_id: "gil", cliente_nome: "Gil Simulado", valor_centavos: 100_000, pago_centavos: 100_000, vencimento: "2026-10-01", pago_em: "2026-10-01" }),
      // Hugo: sem vencimento → alerta de cadastro
      r({ id: "rec-h1", cliente_id: "hugo", cliente_nome: "Hugo Pseudônimo", valor_centavos: 70_000, vencimento: null }),
      // Íris: cancelado → some
      r({ id: "rec-i1", cliente_id: "iris", cliente_nome: "Íris Cancelada", valor_centavos: 999_900, vencimento: "2026-08-01", cancelado: true }),
      // Juca: prometeu pagar dia 20
      r({ id: "rec-j1", cliente_id: "juca", cliente_nome: "Juca Promessa", valor_centavos: 60_000, vencimento: "2026-10-05", promessa_de_pagamento: "2026-10-20" }),
    ],
    movimentos: [
      // Aluguel estável; Marketing subiu em setembro; Software estourou em outubro
      ...["2026-06-05", "2026-07-05", "2026-08-05", "2026-09-05", "2026-10-05"].map((d, i) =>
        m({ id: `mov-alug-${i}`, data: d, valor_centavos: 300_000, categoria: "Aluguel" }),
      ),
      m({ id: "mov-mkt-06", data: "2026-06-10", valor_centavos: 100_000, categoria: "Marketing" }),
      m({ id: "mov-mkt-07", data: "2026-07-10", valor_centavos: 100_000, categoria: "Marketing" }),
      m({ id: "mov-mkt-08", data: "2026-08-10", valor_centavos: 100_000, categoria: "Marketing" }),
      m({ id: "mov-mkt-09", data: "2026-09-10", valor_centavos: 250_000, categoria: "Marketing" }),
      m({ id: "mov-sw-07", data: "2026-07-03", valor_centavos: 20_000, categoria: "Software" }),
      m({ id: "mov-sw-08", data: "2026-08-03", valor_centavos: 20_000, categoria: "Software" }),
      m({ id: "mov-sw-09", data: "2026-09-03", valor_centavos: 20_000, categoria: "Software" }),
      m({ id: "mov-sw-10", data: "2026-10-03", valor_centavos: 90_000, categoria: "Software" }),
      // Café subiu 100% mas é pouco dinheiro → NÃO alerta
      m({ id: "mov-cafe-08", data: "2026-08-02", valor_centavos: 5_000, categoria: "Copa" }),
      m({ id: "mov-cafe-09", data: "2026-09-02", valor_centavos: 10_000, categoria: "Copa" }),
      // Rascunhos: dois parados, um novo
      m({ id: "mov-r1", data: "2026-10-01", valor_centavos: 40_000, estado: "rascunho", fonte: "pluggy" }),
      m({ id: "mov-r2", data: "2026-10-05", valor_centavos: 12_345, estado: "rascunho", fonte: "pluggy", tipo: "entrada" }),
      m({ id: "mov-r3", data: "2026-10-14", valor_centavos: 9_900, estado: "rascunho", fonte: "pluggy" }),
      // Dobra: o mesmo R$ 1.500 no MP e no Pluggy
      m({ id: "mov-mp-1500", data: "2026-10-05", valor_centavos: 150_000, tipo: "entrada", fonte: "mercado_pago", descricao: "Pagamento recebido" }),
      m({ id: "mov-pl-1500", data: "2026-10-05", valor_centavos: 150_000, tipo: "entrada", fonte: "pluggy", descricao: "Depósito" }),
      // Dois MP de R$ 50 e um só Pluggy de R$ 50 no mesmo dia → UMA dobra
      m({ id: "mov-mp-50a", data: "2026-10-08", valor_centavos: 5_000, tipo: "entrada", fonte: "mercado_pago" }),
      m({ id: "mov-mp-50b", data: "2026-10-08", valor_centavos: 5_000, tipo: "entrada", fonte: "mercado_pago" }),
      m({ id: "mov-pl-50", data: "2026-10-08", valor_centavos: 5_000, tipo: "entrada", fonte: "pluggy" }),
      // Descartado não conta como dobra
      m({ id: "mov-mp-77", data: "2026-10-09", valor_centavos: 7_700, tipo: "entrada", fonte: "mercado_pago" }),
      m({ id: "mov-pl-77", data: "2026-10-09", valor_centavos: 7_700, tipo: "entrada", fonte: "pluggy", estado: "descartado" }),
    ],
    contratos: [
      { id: "ct-1", cliente_id: "kiko", cliente_nome: "Kiko Contrato", area: "Trabalhista", assinado_em: "2026-10-05", valor_total_centavos: 600_000, entrada_centavos: 100_000, entrada_recebida_centavos: 0 },
      { id: "ct-2", cliente_id: "lia", cliente_nome: "Lia Contrato", area: "Trabalhista", assinado_em: "2026-10-01", valor_total_centavos: 400_000, entrada_centavos: 100_000, entrada_recebida_centavos: 100_000 },
      // assinado ontem: ainda dentro do prazo, não alerta
      { id: "ct-3", cliente_id: "mel", cliente_nome: "Mel Contrato", area: "Previdenciário", assinado_em: "2026-10-14", valor_total_centavos: 300_000, entrada_centavos: 50_000, entrada_recebida_centavos: 0 },
      // entrada desconhecida: não alerta
      { id: "ct-4", cliente_id: "nina", cliente_nome: "Nina Contrato", area: "Previdenciário", assinado_em: "2026-09-10", valor_total_centavos: 500_000, entrada_centavos: 100_000 },
    ],
    fontes: [
      { id: "pluggy", nome: "Pluggy (extrato)", ultima_leitura: "2026-10-15T22:55:00-03:00", ultimo_dado: "2026-10-14", leitura_a_cada_horas: 0.1, dias_sem_dado_para_alertar: 2 },
      { id: "mercado_pago", nome: "Mercado Pago", ultima_leitura: "2026-10-15T22:55:00-03:00", ultimo_dado: "2026-10-15", leitura_a_cada_horas: 0.1 },
      { id: "planilha", nome: "Planilha oficial", ultima_leitura: "2026-10-15T22:55:00-03:00", ultimo_dado: "2026-10-08", leitura_a_cada_horas: 0.1, dias_sem_dado_para_alertar: 3 },
      { id: "zapsign", nome: "ZapSign", ultima_leitura: null },
    ],
  };
}
