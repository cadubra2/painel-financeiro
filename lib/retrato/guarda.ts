import "server-only";
import { get, put } from "@vercel/blob";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Guarda do ÚLTIMO retrato de cada versão MAIOR. Um arquivo por versão, sobrescrito a cada envio:
 * o 1.x fica no caminho de sempre e o 2.x num caminho próprio, para a virada do coletor (e a volta,
 * tirando a chave CONTRATO_2_NO_PAINEL) nunca apagar o que a outra versão guardou. A tela lê o mais novo.
 * - Na Vercel: Vercel Blob PRIVADO (credencial por OIDC do projeto, ou token).
 * - Na máquina local, sem Blob configurado: .dados/retrato[-v2].json (fora do git).
 * Em produção sem Blob configurado, falha — nunca guarda em disco efêmero calado.
 */
export type Maior = 1 | 2;
export const MAIORES: readonly Maior[] = [1, 2];

// Um caminho por ambiente: o Blob é o mesmo para prévia e produção, e um
// retrato de teste mandado à prévia não pode aparecer na produção.
const AMBIENTE = process.env.VERCEL_ENV ?? "local";
const CAMINHO: Record<Maior, string> = {
  1: `retrato/${AMBIENTE}/atual.json`,
  2: `retrato/${AMBIENTE}/v2/atual.json`,
};

export interface RetratoGuardado {
  recebido_em: string;
  gerado_em: string;
  retrato: unknown;
}

function temBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

function usarDisco(): boolean {
  if (temBlob()) return false;
  if (process.env.VERCEL) throw new Error("Vercel Blob não configurado neste projeto.");
  return true;
}

const NOME_LOCAL: Record<Maior, string> = { 1: "retrato.json", 2: "retrato-v2.json" };

/** O guardado de UMA versão maior. */
export async function lerGuardadoDa(maior: Maior): Promise<RetratoGuardado | null> {
  if (usarDisco()) {
    try {
      return JSON.parse(await readFile(join(process.cwd(), ".dados", NOME_LOCAL[maior]), "utf8")) as RetratoGuardado;
    } catch {
      return null;
    }
  }
  // O 2.0 tem alguns MB descomprimido: com a etag, o Blob só é baixado de novo quando mudou.
  const antes = EM_MEMORIA.get(maior);
  const r = await get(CAMINHO[maior], { access: "private", useCache: false, ifNoneMatch: antes?.etag });
  if (!r) {
    EM_MEMORIA.delete(maior);
    return null;
  }
  if (r.statusCode === 304 && antes) return antes.guardado;
  if (r.statusCode !== 200) return null;
  const guardado = JSON.parse(await new Response(r.stream).text()) as RetratoGuardado;
  EM_MEMORIA.set(maior, { etag: r.blob.etag, guardado });
  return guardado;
}

const EM_MEMORIA = new Map<Maior, { etag: string; guardado: RetratoGuardado }>();

/** Os guardados de todas as versões, do mais novo (gerado_em) para o mais velho. */
export async function lerGuardados(): Promise<RetratoGuardado[]> {
  const todos = await Promise.all(MAIORES.map((m) => lerGuardadoDa(m)));
  return maisNovoPrimeiro(todos.filter((g): g is RetratoGuardado => g !== null));
}

export function maisNovoPrimeiro<T extends { gerado_em: string }>(xs: T[]): T[] {
  return [...xs].sort((a, b) => Date.parse(b.gerado_em) - Date.parse(a.gerado_em));
}

/** O mais novo entre as versões (só a hora: a tela usa para saber se chegou retrato novo). */
export async function lerGuardado(): Promise<RetratoGuardado | null> {
  return (await lerGuardados())[0] ?? null;
}

export async function guardar(maior: Maior, g: RetratoGuardado): Promise<void> {
  const corpo = JSON.stringify(g);
  if (usarDisco()) {
    await mkdir(join(process.cwd(), ".dados"), { recursive: true });
    await writeFile(join(process.cwd(), ".dados", NOME_LOCAL[maior]), corpo, "utf8");
    return;
  }
  await put(CAMINHO[maior], corpo, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
}
