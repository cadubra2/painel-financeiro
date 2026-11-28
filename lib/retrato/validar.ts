import { z } from "zod";
import type { Retrato } from "./tipos";
import { esquema2, type Retrato2 } from "./validar-2";

/**
 * Versões MAIORES que este painel entende. 1 = coletor v9 (1.5/1.6, o de hoje); 2 = coletor v10 (contrato 2.0).
 * As duas valem ao mesmo tempo para a virada (e a volta) do coletor não deixar o painel sem dados.
 */
export const VERSOES_MAIORES_ACEITAS = [1, 2] as const;

const ORIGENS_REGISTRADAS = ["planilha_vencimento_sem_recebimento", "parcela_informada"];
const ORIGENS_DEDUZIDAS = [
  "contrato_ganho_sem_entrada",
  "zapsign_assinado_sem_entrada",
  "consulta_paga_sem_entrada",
  // 1.3.0: parcela N de M paga no Drive (1.Júlia) e nenhum pagamento depois; a próxima é a candidata.
  "drive_parcela_n_de_m",
  // 1.4.0: pagamento parcial "R$ A de B" no Drive (valor = B, ja_recebido = soma dos A) sem o restante depois.
  "drive_pagamento_parcial",
];
/**
 * Encaixe genérico do Drive: qualquer outra origem "drive_*" que o coletor criar (além das listadas acima) é aceita SÓ como dedução — o refine abaixo recusa se vier registrada ou certa.
 */
const ORIGEM_DO_DRIVE = /^drive_[a-z0-9_]+$/;
const origemDeducao = (o: string) => ORIGENS_DEDUZIDAS.includes(o) || ORIGEM_DO_DRIVE.test(o);

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const instante = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "instante inválido");
const centavos = z.number().int().nonnegative();
const texto = z.string().nullable();

const fonte = z.looseObject({
  id: z.string(),
  nome: z.string(),
  situacao: z.enum(["ok", "atrasada", "parada", "falhou", "nao_configurada", "nao_existe"]),
  ultima_leitura_em: instante.nullable(),
  ultimo_dado_em: z.string().nullable(),
  esperado_a_cada_horas: z.number().nullable(),
  registros: z.number().int().nullable(),
  observacao: texto,
});

const movimento = z.looseObject({
  id: z.string(),
  fonte: z.enum(["pluggy", "mercado_pago"]),
  data: data,
  data_no_caixa: data,
  direcao: z.enum(["entrada", "saida"]),
  valor_cents: centavos,
  no_caixa: z.boolean(),
  natureza: z.enum(["movimento", "transferencia_cartao"]),
  estabelecimento: texto,
  possivel_dobra_com: z.array(z.string()),
});

const entrada = z.looseObject({ id: z.string(), recebimento: data.nullable(), vencimento: data.nullable(), valor_cents: centavos });
const saida = z.looseObject({ id: z.string(), pagamento: data.nullable(), conta: texto, plano: texto, valor_cents: centavos });

const esquema = z.looseObject({
  versao_do_contrato: z.string().regex(/^\d+\.\d+\.\d+$/),
  gerado_em: instante,
  fuso: z.string(),
  parametros: z.looseObject({ inicio_do_financeiro: data, janela_de: data, janela_ate: data }),
  fontes: z.array(fonte),
  movimentos: z.array(movimento),
  planilha: z.looseObject({
    lida_em: instante.nullable(),
    entradas: z.array(entrada),
    saidas: z.array(saida),
    obra: z.array(z.looseObject({ id: z.string(), valor_cents: centavos })),
    resumo_mensal: z.array(
      z.looseObject({ mes: z.string().regex(/^\d{4}-\d{2}$/), entradas_cents: z.number().int(), despesas_cents: z.number().int() }),
    ),
  }),
  lancamentos: z.looseObject({
    por_status: z.looseObject({ rascunho: z.number().int(), confirmado: z.number().int(), descartado: z.number().int() }),
    rascunhos_por_idade: z.looseObject({ ate_3_dias: z.number().int(), de_3_a_7_dias: z.number().int(), mais_de_7_dias: z.number().int() }),
    rascunho_mais_antigo_em: instante.nullable(),
  }),
  avisos_abertos: z.array(z.looseObject({ tipo: z.string(), quantidade: z.number().int() })),
  clientes: z.array(z.looseObject({ id: z.string(), nome: z.string(), telefone_final: z.string().regex(/^\d{4}$/).nullable() })),
  a_receber: z.array(
    z
      .looseObject({
        id: z.string(),
        cliente_id: z.string(),
        origem: z.string().refine((o) => ORIGENS_REGISTRADAS.includes(o) || origemDeducao(o), "origem desconhecida"),
        tipo_de_informacao: z.enum(["registrado", "deducao"]),
        rotulo: z.string(),
        valor_cents: centavos.nullable(),
        ja_recebido_cents: centavos,
        vencimento: data.nullable(),
        referencia_em: data,
        confianca: z.enum(["certo", "provavel", "palpite"]),
        evidencias: z.array(z.string()),
      })
      // 1.1.0: registrado ⇔ origem registrada ⇔ confiança "certo". O schema reprova misturar.
      .refine((a) =>
        ORIGENS_REGISTRADAS.includes(a.origem)
          ? a.tipo_de_informacao === "registrado" && a.confianca === "certo"
          : a.tipo_de_informacao === "deducao" && a.confianca !== "certo",
        "tipo_de_informacao/confianca não combinam com a origem",
      ),
  ),
  conexao_do_banco: z
    .looseObject({
      lida_em: instante.nullable(),
      falha_na_leitura: texto,
      status: texto,
      ultima_atualizacao_em: instante.nullable(),
      consentimento_expira_em: instante.nullable(),
      precisa_reconectar: z.boolean(),
      motivos: z.array(z.string()),
      o_que_fazer: texto,
    })
    .nullable()
    .optional(),
  lacunas: z.array(z.looseObject({ codigo: z.string(), gravidade: z.enum(["info", "atencao", "grave"]), texto: z.string() })),
});

export type RetratoValido = { maior: 1; retrato: Retrato } | { maior: 2; retrato: Retrato2 };
export type ResultadoDaValidacao = ({ ok: true } & RetratoValido) | { ok: false; motivo: string };

function motivoDoZod(e: z.ZodError): string {
  const primeiro = e.issues[0];
  const onde = primeiro ? primeiro.path.join(".") || "(raiz)" : "(raiz)";
  return `forma inválida em ${onde}`;
}

/** Confere a forma do retrato. Nunca devolve o conteúdo no motivo (pode ter nome de cliente). */
export function validarRetrato(bruto: unknown): ResultadoDaValidacao {
  const versao = (bruto as { versao_do_contrato?: unknown } | null)?.versao_do_contrato;
  const m = typeof versao === "string" ? /^(\d+)\.\d+\.\d+$/.exec(versao) : null;
  if (!m) return { ok: false, motivo: "forma inválida em versao_do_contrato" };
  const maior = Number(m[1]);

  if (maior === 2) {
    const r = esquema2.safeParse(bruto);
    if (!r.success) return { ok: false, motivo: motivoDoZod(r.error) };
    // Paginação de reserva (CONTRATO-2.0.md, "Tamanho e janela"): hoje é sempre 1 de 1. Montar as partes
    // fica para quando o coletor precisar; até lá, retrato em partes é recusado em vez de publicado pela metade.
    if (r.data.pacote.de !== 1 || r.data.pacote.parte !== 1) {
      return { ok: false, motivo: `pacote em partes (${r.data.pacote.parte} de ${r.data.pacote.de}) ainda não é aceito pelo painel` };
    }
    return { ok: true, maior: 2, retrato: r.data };
  }

  if (maior === 1) {
    const r = esquema.safeParse(bruto);
    if (!r.success) return { ok: false, motivo: motivoDoZod(r.error) };
    return { ok: true, maior: 1, retrato: r.data as unknown as Retrato };
  }

  return { ok: false, motivo: `versão do contrato ${versao} não suportada (aceito ${VERSOES_MAIORES_ACEITAS.map((v) => `${v}.x`).join(" e ")})` };
}
