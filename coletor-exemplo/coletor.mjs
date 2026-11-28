#!/usr/bin/env node
/**
 * Coletor de exemplo (linha de comando).
 *
 *   node coletor-exemplo/coletor.mjs                          # só mostra o resumo e grava coletor-exemplo/saida/retrato.json
 *   node coletor-exemplo/coletor.mjs --enviar http://localhost:3000/api/retrato
 *
 * Para enviar, o painel e este script precisam do MESMO PAINEL_HMAC_SEGREDO (variável de ambiente).
 * Opções: --dados <pasta com os CSVs> (padrão: coletor-exemplo/dados), --saida <arquivo.json>.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { lerCsvsDe, montarRetrato, prepararEnvio } from "./montar-retrato.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opcao = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
};

const pasta = resolve(opcao("--dados") ?? join(aqui, "dados"));
const saida = resolve(opcao("--saida") ?? join(aqui, "saida", "retrato.json"));
const destino = opcao("--enviar");

const retrato = montarRetrato(lerCsvsDe(pasta));
mkdirSync(dirname(saida), { recursive: true });
writeFileSync(saida, `${JSON.stringify(retrato, null, 2)}\n`);

const reais = (c) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const naSoma = retrato.extrato.filter((l) => l.soma.na_soma);
const soma = (dir) => naSoma.filter((l) => l.direcao === dir).reduce((s, l) => s + l.valor_cents, 0);
const casadas = retrato.extrato.filter((l) => l.fonte === "mercado_pago" && l.conferencia.par === "casou").length;
const faltam = retrato.extrato.filter((l) => l.fonte === "mercado_pago" && l.conferencia.par !== "casou").length;
console.log(`Retrato ${retrato.versao_do_contrato} gerado em ${retrato.gerado_em} → ${saida}`);
console.log(`  ${retrato.extrato.length} linhas no extrato · entrou ${reais(soma("entrada"))} · saiu ${reais(soma("saida"))}`);
console.log(`  banco × planilha: ${casadas} transações casadas, ${faltam} sem lançamento na planilha`);

if (destino) {
  const { corpo, cabecalhos } = prepararEnvio(retrato, process.env.PAINEL_HMAC_SEGREDO);
  const r = await fetch(destino, { method: "POST", headers: cabecalhos, body: corpo });
  const texto = await r.text();
  console.log(`POST ${destino} → ${r.status} ${texto}`);
  if (!r.ok) process.exit(1);
}
