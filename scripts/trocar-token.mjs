// Troca o token do LINK SECRETO do painel. Todo link e todo cookie antigos param de valer.
//
// Uso (na pasta do painel, com o projeto já ligado à Vercel por `vercel link`):
//   node scripts/trocar-token.mjs [arquivo-onde-guardar-o-token]
//
// 1. gera um token novo (32 bytes aleatórios, 43 caracteres);
// 2. se um arquivo for passado, guarda o token nele (mantenha FORA do git);
// 3. troca PAINEL_LINK_TOKEN na produção da Vercel, pela entrada padrão (sem aparecer na tela);
// 4. republica a produção (variável nova só vale depois de publicar);
// 5. imprime o link novo — passe só para quem pode ver o financeiro.
//
// Endereço público do painel: variável PAINEL_ENDERECO (ex.: https://seu-painel.vercel.app).
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const ARQUIVO = process.argv[2] ? resolve(process.argv[2]) : null;
const ENDERECO = process.env.PAINEL_ENDERECO ?? "https://seu-painel.vercel.app";

function vercel(args, entrada) {
  const r = spawnSync("npx", ["--yes", "vercel@latest", ...args], {
    input: entrada,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: [entrada === undefined ? "inherit" : "pipe", "pipe", "pipe"],
  });
  return { ok: r.status === 0, saida: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

const token = randomBytes(32).toString("base64url");
if (ARQUIVO) {
  mkdirSync(dirname(ARQUIVO), { recursive: true });
  writeFileSync(ARQUIVO, token, { encoding: "utf8" });
  console.log(`1/3 Token novo guardado em ${ARQUIVO}`);
} else {
  console.log("1/3 Token novo gerado (não foi guardado em arquivo).");
}

vercel(["env", "rm", "PAINEL_LINK_TOKEN", "production", "--yes"]);
const add = vercel(["env", "add", "PAINEL_LINK_TOKEN", "production", "--yes"], token);
if (!add.ok) {
  console.error("Falhou ao gravar PAINEL_LINK_TOKEN na Vercel. Nada foi republicado.");
  process.exit(1);
}
console.log("2/3 PAINEL_LINK_TOKEN trocado na produção da Vercel.");

const dep = vercel(["deploy", "--prod", "--yes"]);
if (!dep.ok) {
  console.error("A variável foi trocada, mas a publicação falhou. Rode: npx vercel deploy --prod");
  process.exit(1);
}
console.log("3/3 Produção republicada. O link antigo já não abre.\n");
console.log(`Link novo: ${ENDERECO}/p/${token}`);
