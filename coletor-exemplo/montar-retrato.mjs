/**
 * Coletor de EXEMPLO: monta um retrato no contrato 2.5.0 a partir de três CSVs fictícios
 * (extrato do banco, planilha de entradas e planilha de saídas) e o assina com HMAC do mesmo jeito
 * que o coletor de produção. O de produção lê as APIs do banco, a planilha oficial e o grupo do
 * WhatsApp do financeiro numa VPS, a cada 5 minutos; este faz o mesmo papel com arquivos locais,
 * para demonstrar o fluxo de ponta a ponta sem nenhuma credencial real.
 *
 * O que ele decide (o painel nunca "rebaixa" essas decisões, só completa):
 * - cada linha da planilha procura no banco a transação de mesma direção e mesmo valor a até 3 dias;
 *   achando, o banco fica "conferido" e a linha da planilha vira ESPELHO (fora da soma, para o mesmo
 *   dinheiro não contar duas vezes);
 * - linha da planilha com data depois de hoje é "prevista" (fora da soma);
 * - saída do banco marcada com `distribuicao` é distribuição aos sócios (não é despesa).
 */
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

export const VERSAO_DO_CONTRATO = "2.5.0";
const JANELA_DO_PAR_DIAS = 3;
/** Mês em que os CSVs foram escritos. O coletor empurra as datas para o mês de "hoje". */
export const MES_DOS_CSVS = "2026-11";

// ————————————————————————————————————————— CSV
const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);
/** CSV simples (vírgula, primeira linha = cabeçalho, sem aspas). Suficiente para os arquivos de exemplo. */
export function lerCsv(texto) {
  const linhas = texto.replace(BOM, "").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  const [cabecalho, ...resto] = linhas;
  const nomes = cabecalho.split(",").map((s) => s.trim());
  return resto.map((l) => {
    const celulas = l.split(",");
    return Object.fromEntries(nomes.map((n, i) => [n, (celulas[i] ?? "").trim()]));
  });
}

export function lerCsvsDe(pasta) {
  const ler = (nome) => lerCsv(readFileSync(join(pasta, nome), "utf8"));
  return { banco: ler("banco.csv"), entradas: ler("planilha-entradas.csv"), saidas: ler("planilha-saidas.csv") };
}

// ————————————————————————————————————————— datas e valores
const paraCentavos = (s) => Math.round(Number(String(s).replace(",", ".")) * 100);
const DIA_MS = 86_400_000;
const diasEntre = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DIA_MS);
const somarDias = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);

/** Empurra a data N meses, mantendo o dia (limitado ao último dia do mês de destino). */
export function deslocarMeses(data, n) {
  const [a, m, d] = data.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return `${ano}-${String(mes).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

function mesesAte(mesDe, mesAte) {
  const [a1, m1] = mesDe.split("-").map(Number);
  const [a2, m2] = mesAte.split("-").map(Number);
  return a2 * 12 + m2 - (a1 * 12 + m1);
}

/** Dia de hoje no fuso do escritório (UTC-3, sem horário de verão). */
export function hojeNoFuso(agora) {
  return new Date(agora.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

// ————————————————————————————————————————— linhas do extrato
function novaLinha(x) {
  return {
    id: x.id,
    fonte: x.fonte,
    banco: x.fonte === "mercado_pago" ? "Mercado Pago" : null,
    conta: x.fonte === "mercado_pago" ? "conta_corrente" : null,
    data: x.data,
    data_no_caixa: x.data,
    ocorrido_em: x.ocorrido_em ?? null,
    direcao: x.direcao,
    valor_cents: x.valor_cents,
    bruto_cents: null,
    taxa_cents: null,
    situacao: x.situacao,
    natureza: "movimento",
    operacao: x.operacao ?? null,
    descricao_curta: x.descricao,
    categoria: { plano: null, conta: null, tipo: null, operacional: null, tipo_de_entrada: null, de_onde: null, ...x.categoria },
    pessoa: x.pessoa ?? null,
    caso: x.caso ?? null,
    conferencia: { situacao: "nao_conferido", por: null, em: null, linha_da_planilha: null, par: "sem_par", par_ids: [], lancamento: null },
    soma: { na_soma: true, motivo_fora: null },
    possivel_dobra_com: [],
    agregada: false,
    atribuicao: x.atribuicao ?? null,
    ...(x.distribuicao_aos_socios ? { distribuicao_aos_socios: x.distribuicao_aos_socios } : {}),
  };
}

function doBanco(csv, deslocar) {
  return csv.map((r, i) => {
    const data = deslocar(r.data);
    const temCaso = r.direcao === "entrada" && (r.area || r.advogado);
    return novaLinha({
      id: `mp_EXEMPLO${String(i + 1).padStart(4, "0")}`,
      fonte: "mercado_pago",
      data,
      // A hora do CSV é a do escritório (UTC-3).
      ocorrido_em: r.hora ? new Date(Date.parse(`${data}T${r.hora}:00-03:00`)).toISOString().replace(/\.000Z$/, "Z") : null,
      direcao: r.direcao,
      valor_cents: paraCentavos(r.valor),
      situacao: "lancada",
      operacao: r.meio || null,
      descricao: r.descricao,
      pessoa: r.pessoa ? { papel: r.papel || (r.direcao === "entrada" ? "pagador" : "fornecedor"), nome: r.pessoa, cliente_id: null, como_ligou: null } : null,
      caso: temCaso ? { id: `cs_EXEMPLO${String(i + 1).padStart(4, "0")}`, area: r.area || null, advogado: r.advogado || null, captacao: null, origem: null, status: "won" } : null,
      atribuicao: r.direcao === "entrada" ? { advogado: r.advogado || null, quem_fechou: null, quem_fechou_de: null } : null,
      distribuicao_aos_socios: r.direcao === "saida" && r.distribuicao ? r.distribuicao : null,
    });
  });
}

function daPlanilha(csv, direcao, deslocar, hoje) {
  const fonte = direcao === "entrada" ? "planilha_entradas" : "planilha_saidas";
  return csv.map((r, i) => {
    const data = deslocar(r.data);
    const prevista = data > hoje;
    const l = novaLinha({
      id: `${direcao === "entrada" ? "pe" : "ps"}_EXEMPLO${String(i + 1).padStart(4, "0")}`,
      fonte,
      data,
      direcao,
      valor_cents: paraCentavos(r.valor),
      situacao: prevista ? "prevista" : "registrada",
      descricao: [r.conta, r.cliente || r.fornecedor].filter(Boolean).join(" · "),
      categoria: {
        plano: r.plano || (direcao === "entrada" ? "Receita Operacional" : null),
        conta: r.conta || null,
        tipo_de_entrada: r.tipo_de_entrada || null,
        de_onde: "planilha",
      },
      pessoa:
        r.cliente || r.fornecedor
          ? { papel: direcao === "entrada" ? "cliente" : "fornecedor", nome: r.cliente || r.fornecedor, cliente_id: null, como_ligou: null }
          : null,
    });
    // A linha da planilha É o lançamento: ela está conferida por definição.
    l.conferencia = { ...l.conferencia, situacao: "conferido", por: "planilha", linha_da_planilha: 2 + i, par: "sem_par" };
    if (prevista) l.soma = { na_soma: false, motivo_fora: "prevista" };
    return l;
  });
}

/** Casa planilha × banco: mesma direção, mesmo valor, até 3 dias; fica o par mais perto, um para um. */
export function casar(banco, planilha) {
  const usados = new Set();
  for (const p of [...planilha].sort((a, b) => a.data.localeCompare(b.data))) {
    if (!p.soma.na_soma) continue; // prevista: ainda não aconteceu
    const candidatos = banco
      .filter((b) => !usados.has(b.id) && b.direcao === p.direcao && b.valor_cents === p.valor_cents)
      .map((b) => ({ b, d: Math.abs(diasEntre(b.data, p.data)) }))
      .filter((c) => c.d <= JANELA_DO_PAR_DIAS)
      .sort((x, y) => x.d - y.d || x.b.data.localeCompare(y.b.data));
    const achado = candidatos[0]?.b;
    if (!achado) continue;
    usados.add(achado.id);
    achado.conferencia = { ...achado.conferencia, situacao: "conferido", por: "planilha", par: "casou", par_ids: [p.id], linha_da_planilha: p.conferencia.linha_da_planilha };
    p.conferencia = { ...p.conferencia, par: "casou", par_ids: [achado.id] };
    p.soma = { na_soma: false, motivo_fora: "espelho_do_banco" };
    if (p.categoria.tipo_de_entrada && !achado.categoria.tipo_de_entrada) achado.categoria = { ...achado.categoria, ...p.categoria };
  }
}

// ————————————————————————————————————————— o retrato
/**
 * @param {{ banco: object[], entradas: object[], saidas: object[] }} csvs
 * @param {{ agora?: Date }} [op]
 */
export function montarRetrato(csvs, op = {}) {
  const agora = op.agora ?? new Date();
  const hoje = hojeNoFuso(agora);
  const n = mesesAte(MES_DOS_CSVS, hoje.slice(0, 7));
  const deslocar = (d) => deslocarMeses(d, n);

  const banco = doBanco(csvs.banco, deslocar).filter((l) => l.data <= hoje);
  const entradas = daPlanilha(csvs.entradas, "entrada", deslocar, hoje);
  const saidas = daPlanilha(csvs.saidas, "saida", deslocar, hoje);
  casar(banco, [...entradas, ...saidas]);

  const extrato = [...banco, ...entradas, ...saidas].sort((a, b) => b.data_no_caixa.localeCompare(a.data_no_caixa) || a.id.localeCompare(b.id));
  const geradoEm = agora.toISOString().replace(/\.\d{3}Z$/, "Z");
  const janelaDe = `${deslocarMeses(`${hoje.slice(0, 7)}-01`, -12)}`;
  const ultimo = (xs) => xs.map((l) => l.data).sort().at(-1) ?? null;
  const fonte = (id, nome, linhas) => ({
    id,
    nome,
    situacao: "ok",
    ultima_leitura_em: geradoEm,
    ultimo_dado_em: ultimo(linhas),
    esperado_a_cada_horas: 1,
    registros: linhas.length,
    observacao: "Arquivo CSV de exemplo (dados fictícios).",
  });

  const conteudo = { extrato };
  return {
    versao_do_contrato: VERSAO_DO_CONTRATO,
    gerado_em: geradoEm,
    fuso: "America/Fortaleza",
    coletor: { versao: "exemplo", intervalo_minutos: 5, rodada_ms: null },
    pacote: {
      rodada_id: `r${geradoEm.replace(/[-:]/g, "")}`,
      parte: 1,
      de: 1,
      conteudo_sha256: createHash("sha256").update(JSON.stringify(conteudo)).digest("hex"),
    },
    parametros: {
      inicio_do_financeiro: janelaDe,
      mercado_pago_desde: janelaDe,
      janela_de: janelaDe,
      janela_ate: hoje,
      previstas_ate: somarDias(hoje, 31),
      janela_meses: 13,
      modo_do_grupo: "desligado",
      fonte_do_painel: "completo",
    },
    fontes: [
      fonte("mercado_pago", "Banco (CSV de exemplo)", banco),
      fonte("planilha_entradas", "Planilha · Entradas (CSV de exemplo)", entradas),
      fonte("planilha_saidas", "Planilha · Saídas (CSV de exemplo)", saidas),
    ],
    conexao_do_banco: null,
    saldos: null,
    extrato,
    a_receber: [],
    contratos: null,
    consultas: [],
    parcelas_do_drive: [],
    clientes: [],
    resumo_mensal: [],
    conferencia: {
      lancamentos: {
        por_status: { rascunho: 0, confirmado: 0, descartado: 0 },
        rascunhos_por_idade: { ate_3_dias: 0, de_3_a_7_dias: 0, mais_de_7_dias: 0 },
        rascunho_mais_antigo_em: null,
        confirmados_ultimos_30d: 0,
        escondidos_antes_do_inicio: 0,
      },
      avisos_abertos: [],
      grupo: {
        mensagens: 0,
        com_anexo: 0,
        desde_o_inicio: 0,
        com_anexo_desde_o_inicio: 0,
        ultima_mensagem_em: null,
        lidos_por_ia: 0,
        lancamentos_com_contato: 0,
        lancamentos_com_caso: 0,
      },
    },
    lacunas: [
      {
        codigo: "coletor_de_exemplo",
        gravidade: "info",
        texto: "Retrato montado pelo coletor de exemplo, a partir de CSVs fictícios.",
        o_que_fazer: null,
      },
    ],
    por_socio: { socios: ["Diego", "Marcos", "Tiago"] },
  };
}

// ————————————————————————————————————————— envio assinado
/**
 * Corpo e cabeçalhos do POST /api/retrato: corpo em gzip e
 *   x-retrato-carimbo:    segundos Unix do envio
 *   x-retrato-assinatura: sha256=<hex de HMAC-SHA256(segredo, carimbo + "." + corpo)>
 */
export function prepararEnvio(retrato, segredo, agoraS = Math.floor(Date.now() / 1000)) {
  if (!segredo || segredo.length < 32) throw new Error("PAINEL_HMAC_SEGREDO ausente ou com menos de 32 caracteres.");
  const corpo = gzipSync(Buffer.from(JSON.stringify(retrato)));
  const carimbo = String(agoraS);
  const assinatura = createHmac("sha256", segredo).update(`${carimbo}.`).update(corpo).digest("hex");
  return {
    corpo,
    cabecalhos: {
      "content-type": "application/gzip",
      "x-retrato-carimbo": carimbo,
      "x-retrato-assinatura": `sha256=${assinatura}`,
    },
  };
}
