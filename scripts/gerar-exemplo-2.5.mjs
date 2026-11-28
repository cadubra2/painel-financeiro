#!/usr/bin/env node
/**
 * Gera exemplo/retrato.exemplo-2.5.json: um retrato FALSO no contrato 2.5.0, com 13 meses (nov/2025 a 17/11/2026), para a
 * DEMONSTRAÇÃO do painel (prévia com PAINEL_DEMO=1) e para as fotos da prova da versão 2.
 *
 * Nenhum número nem nome é do escritório: clientes são "Cliente A, B, C…", os valores saem de um sorteio com semente
 * fixa (o arquivo sai igual toda vez). Parte do exemplo-2.0.json (fontes, saldos, a receber, contratos…), com as datas
 * empurradas 32 dias para frente, e troca o extrato inteiro.
 *
 *   node scripts/gerar-exemplo-2.5.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = JSON.parse(readFileSync(join(raiz, "exemplo", "retrato.exemplo-2.0.json"), "utf8"));

// ————————————————————————————————————————— sorteio com semente (mulberry32)
let semente = 20261118;
function sorte() {
  semente |= 0;
  semente = (semente + 0x6d2b79f5) | 0;
  let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const entre = (a, b) => a + Math.floor(sorte() * (b - a + 1));
const umDe = (xs) => xs[Math.floor(sorte() * xs.length)];

// ————————————————————————————————————————— datas
const HOJE = "2026-11-17";
const GERADO_EM = "2026-11-17T15:26:00Z";
const DESLOCAR_DIAS = 32;

function maisDias(d, n) {
  return new Date(Date.parse(`${d.slice(0, 10)}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
/** Empurra toda data e instante do bloco 32 dias para frente (o exemplo 2.0 é de 16/10/2026). */
function deslocar(x) {
  if (typeof x === "string") {
    if (/^\d{4}-\d{2}-\d{2}T/.test(x)) return new Date(Date.parse(x) + DESLOCAR_DIAS * 86_400_000).toISOString().replace(/\.000Z$/, "Z");
    if (/^\d{4}-\d{2}-\d{2}$/.test(x)) return maisDias(x, DESLOCAR_DIAS);
    if (/^\d{4}-\d{2}$/.test(x)) return maisDias(`${x}-15`, DESLOCAR_DIAS).slice(0, 7);
    return x;
  }
  if (Array.isArray(x)) return x.map(deslocar);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, deslocar(v)]));
  return x;
}
const fimDoMes = (mes) => {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const MESES = [];
for (let i = 12; i >= 0; i--) {
  const t = 2026 * 12 + 10 - i; // novembro de 2026 = mês 10 (0-based)
  MESES.push(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`);
}

// ————————————————————————————————————————— linhas do extrato
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
const SOCIOS = [
  { advogado: "Diego", area: "Imobiliário" },
  { advogado: "Marcos", area: "Administrativo" },
  { advogado: "Tiago", area: "Educacional" },
];
const TIPOS = ["parcela", "contrato_inicial", "exito", "mensal", "consulta", "parcela", "mensal"];
const NOME_DO_TIPO = { parcela: "Parcela", contrato_inicial: "Contrato (valor inicial)", exito: "Êxito", mensal: "Mensalidade", consulta: "Consulta" };
let seq = 0;
const novoId = (prefixo) => `${prefixo}_FALSO${String(++seq).padStart(6, "0")}`;

function linha({ fonte = "mercado_pago", dia, direcao, valor, descricao, conta = "conta_corrente", operacao = "pix", categoria, pessoa = null, caso = null, conferido, atribuicao, extra = {} }) {
  const naSoma = extra.na_soma ?? true;
  return {
    id: novoId(fonte === "mercado_pago" ? "mv" : fonte.startsWith("pluggy") ? "pg" : "pl"),
    fonte,
    banco: fonte.startsWith("planilha") ? null : "Mercado Pago",
    conta: fonte.startsWith("planilha") ? null : conta,
    data: dia,
    data_no_caixa: dia,
    ocorrido_em: `${dia}T${String(entre(11, 21)).padStart(2, "0")}:${String(entre(0, 59)).padStart(2, "0")}:00Z`,
    direcao,
    valor_cents: valor,
    bruto_cents: null,
    taxa_cents: null,
    situacao: extra.situacao ?? (fonte.startsWith("planilha") ? "registrada" : "lancada"),
    natureza: extra.natureza ?? "movimento",
    operacao: fonte.startsWith("planilha") ? null : operacao,
    descricao_curta: descricao,
    categoria: { plano: null, conta: null, tipo: null, operacional: null, tipo_de_entrada: null, de_onde: null, ...categoria },
    pessoa,
    caso,
    conferencia: {
      situacao: conferido ? "conferido" : "nao_conferido",
      por: conferido ? "planilha" : null,
      em: null,
      linha_da_planilha: null,
      par: conferido ? "casou" : "sem_par",
      par_ids: [],
      lancamento: null,
    },
    soma: { na_soma: naSoma, motivo_fora: naSoma ? null : extra.motivo_fora },
    possivel_dobra_com: [],
    agregada: false,
    atribuicao: atribuicao ?? null,
    ...(extra.distribuicao_aos_socios ? { distribuicao_aos_socios: extra.distribuicao_aos_socios } : {}),
  };
}

const extrato = [];
const resumo = [];

for (const mes of MESES) {
  const atual = mes === HOJE.slice(0, 7);
  const ultimoDia = atual ? Number(HOJE.slice(8, 10)) : Number(fimDoMes(mes).slice(8, 10));
  // Até quando a planilha já foi lançada (no mês atual, só a primeira quinzena).
  const conferidoAte = atual ? 10 : 99;
  const alvoEntradas = atual ? 5_240_000 : mes === "2026-09" ? entre(14_000_000, 15_500_000) : entre(8_200_000, 12_400_000);
  let entrou = 0;
  let despesas = 0;

  // Entradas: Pix de clientes e vendas no cartão, até o alvo.
  while (entrou < alvoEntradas) {
    const dia = `${mes}-${String(entre(1, ultimoDia)).padStart(2, "0")}`;
    const cartao = sorte() < 0.3;
    const valor = cartao ? entre(30_000, 120_000) : entre(150_000, 560_000);
    const quem = umDe(SOCIOS);
    const semSocio = sorte() < 0.28;
    const conferido = Number(dia.slice(8, 10)) <= conferidoAte;
    const letra = umDe(LETRAS);
    const tipoDeEntrada = cartao ? "consulta" : umDe(TIPOS);
    extrato.push(
      linha({
        dia,
        direcao: "entrada",
        valor,
        operacao: cartao ? "cartao" : "pix",
        descricao: cartao ? "Pagamento recebido · cartão de crédito" : "Pix recebido",
        categoria: conferido ? { plano: "Receita Operacional", conta: NOME_DO_TIPO[tipoDeEntrada], tipo_de_entrada: tipoDeEntrada, de_onde: "planilha" } : {},
        pessoa: { papel: "cliente", nome: `Cliente ${letra}`, cliente_id: null, como_ligou: "nome_exato_unico" },
        caso: semSocio ? null : { id: novoId("cs"), area: quem.area, advogado: quem.advogado, captacao: null, origem: null, status: "won" },
        conferido,
        atribuicao: { advogado: semSocio ? null : quem.advogado, quem_fechou: null, quem_fechou_de: null, socio_moskit: null },
      }),
    );
    entrou += valor;
  }

  // Saídas fixas do mês e algumas variáveis (só os dias que já passaram).
  const fixas = [
    [5, 650_000, "Boleto pago · Aluguel", "Aluguel", "pluggy_conta"],
    [5, entre(1_750_000, 1_900_000), "Pix enviado · Folha de pagamento (somado)", "Salários", "pluggy_conta"],
    [8, 185_000, "Boleto pago · Contador", "Contador", "pluggy_conta"],
    [10, 320_000, "Pix enviado · Bolsas de estágio (somado)", "Bolsas", "pluggy_conta"],
    [12, entre(45_000, 72_000), "Tarifa", "Tarifa", "mercado_pago"],
    [14, 185_000, "Boleto pago · Sistema jurídico", "Software", "pluggy_conta"],
    [16, entre(180_000, 420_000), "Cartão · Anúncios", "Marketing", "pluggy_cartao"],
    [18, entre(250_000, 900_000), "Cartão · Material da obra", "Obra", "pluggy_cartao"],
    [22, entre(120_000, 380_000), "Pix enviado · Fornecedor", "Serviços", "pluggy_conta"],
    [26, entre(800_000, 1_600_000), "Pix enviado · Impostos (DAS)", "Impostos", "pluggy_conta"],
    [27, entre(150_000, 300_000), "Boleto pago · Energia e internet", "Contas de consumo", "pluggy_conta"],
  ];
  for (const [d, valor, descricao, conta, fonte] of fixas) {
    if (d > ultimoDia) continue;
    const dia = `${mes}-${String(d).padStart(2, "0")}`;
    extrato.push(
      linha({
        fonte,
        dia,
        direcao: "saida",
        valor,
        conta: fonte === "pluggy_cartao" ? "cartao_credito" : "conta_corrente",
        operacao: fonte === "pluggy_cartao" ? "cartao" : descricao.startsWith("Boleto") ? "boleto" : descricao === "Tarifa" ? "tarifa" : "pix",
        descricao,
        categoria: { plano: "Despesas", conta, tipo: "Fixo", de_onde: "planilha" },
        conferido: d <= conferidoAte,
      }),
    );
    despesas += valor;
  }

  // Distribuição aos sócios: julho e novembro de 2026 (valores INVENTADOS).
  const distribuicoes = { "2026-07": [[10, 1_500_000], [10, 1_500_000]], "2026-11": [[9, 1_820_000], [9, 1_260_000], [9, 1_240_000]] }[mes] ?? [];
  for (const [d, valor] of distribuicoes) {
    extrato.push(
      linha({
        fonte: "pluggy_conta",
        dia: `${mes}-${String(d).padStart(2, "0")}`,
        direcao: "saida",
        valor,
        descricao: "Pix enviado · distribuição aos sócios",
        conferido: !atual,
        categoria: atual ? {} : { plano: "Dividendos", conta: "Distribuição de lucros", de_onde: "planilha" },
        extra: { distribuicao_aos_socios: "documento" },
      }),
    );
  }

  resumo.push({
    mes,
    entradas_cents: Math.round(entrou * 0.98),
    despesas_cents: Math.round(despesas * 1.01),
    investimento_expansao_cents: 0,
    demais_despesas_cents: 0,
  });
}

// O que fica FORA da soma, para o Extrato mostrar riscado: a fatura do cartão e um espelho da planilha.
extrato.push(
  linha({
    fonte: "pluggy_conta",
    dia: "2026-11-10",
    direcao: "saida",
    valor: 330_000,
    operacao: "transferencia",
    descricao: "Pagamento da fatura do cartão",
    categoria: { plano: "Transferência entre contas", conta: "Transferência entre contas" },
    conferido: true,
    extra: { na_soma: false, motivo_fora: "transferencia_cartao", natureza: "transferencia_cartao" },
  }),
  linha({
    fonte: "planilha_entradas",
    dia: "2026-11-04",
    direcao: "entrada",
    valor: 210_000,
    descricao: "Contrato (valor inicial)",
    categoria: { plano: "Receita Operacional", conta: "Contrato (valor inicial)", tipo_de_entrada: "contrato_inicial", de_onde: "planilha" },
    pessoa: { papel: "cliente", nome: "Cliente B", cliente_id: null, como_ligou: null },
    conferido: true,
    extra: { na_soma: false, motivo_fora: "espelho_do_banco" },
  }),
  // Pagamentos ainda pendentes no Mercado Pago (o valor é o bruto).
  linha({ dia: "2026-11-16", direcao: "entrada", valor: 48_000, operacao: "cartao", descricao: "Pagamento recebido · cartão de crédito", conferido: false, extra: { situacao: "pendente" } }),
  linha({ dia: "2026-11-17", direcao: "entrada", valor: 32_000, operacao: "cartao", descricao: "Pagamento recebido · cartão de crédito", conferido: false, extra: { situacao: "pendente" } }),
);

extrato.sort((a, b) => a.data_no_caixa.localeCompare(b.data_no_caixa) || a.id.localeCompare(b.id));

// ————————————————————————————————————————— o retrato
const deslocado = deslocar(base);
const retrato = {
  ...deslocado,
  versao_do_contrato: "2.5.0",
  gerado_em: GERADO_EM,
  coletor: { versao: "17", intervalo_minutos: 5, rodada_ms: 7400 },
  pacote: { ...deslocado.pacote, rodada_id: "r20261117T152600Z" },
  parametros: { ...deslocado.parametros, inicio_do_financeiro: "2026-09-29", mercado_pago_desde: "2026-10-14", janela_de: "2025-11-01", janela_ate: HOJE },
  fontes: deslocado.fontes.map((f) => ({
    ...f,
    ultima_leitura_em: f.ultima_leitura_em ? "2026-11-17T15:25:00Z" : null,
    ultimo_dado_em: f.ultimo_dado_em ? (f.ultimo_dado_em.length > 10 ? "2026-11-17T14:40:00Z" : HOJE) : null,
  })),
  extrato,
  resumo_mensal: resumo.filter((r) => r.mes !== HOJE.slice(0, 7)),
  por_socio: { socios: ["Marcos", "Diego", "Tiago"] },
  saldo_do_mercado_pago: {
    lido_em: "2026-11-17T15:25:40Z",
    falha_na_leitura: null,
    disponivel_cents: 2_845_112,
    a_liberar_cents: 590_000,
    total_cents: 3_435_112,
  },
};

writeFileSync(join(raiz, "exemplo", "retrato.exemplo-2.5.json"), `${JSON.stringify(retrato, null, 1)}\n`);
console.log(`exemplo/retrato.exemplo-2.5.json: ${extrato.length} linhas no extrato, ${MESES[0]} a ${HOJE}`);
