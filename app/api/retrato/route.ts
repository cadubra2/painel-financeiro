import { gunzipSync } from "node:zlib";
import { conferirAssinatura } from "@/lib/retrato/assinatura";
import { guardar, lerGuardadoDa } from "@/lib/retrato/guarda";
import { validarRetrato } from "@/lib/retrato/validar";

/**
 * Recebe o retrato do coletor da VPS. Só aceita corpo assinado com o HMAC
 * (PAINEL_HMAC_SEGREDO). Aceita contrato 1.x e 2.x. Não há GET: ler o retrato só pelas telas, com o link.
 * As respostas nunca ecoam o conteúdo do retrato.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMITE_BYTES = 4 * 1024 * 1024;
const LIMITE_DESCOMPRIMIDO = 30 * 1024 * 1024;

function resposta(status: number, corpo: Record<string, unknown>) {
  return Response.json(corpo, { status, headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength === 0) return resposta(400, { erro: "corpo vazio" });
  if (bytes.byteLength > LIMITE_BYTES) return resposta(413, { erro: "corpo grande demais" });

  const conferencia = conferirAssinatura({
    segredo: process.env.PAINEL_HMAC_SEGREDO,
    carimbo: req.headers.get("x-retrato-carimbo"),
    assinatura: req.headers.get("x-retrato-assinatura"),
    corpo: bytes,
    agoraS: Math.floor(Date.now() / 1000),
  });
  if (!conferencia.ok) return resposta(401, { erro: conferencia.motivo });

  let json: unknown;
  try {
    const ehGzip = bytes[0] === 0x1f && bytes[1] === 0x8b;
    const texto = ehGzip
      ? gunzipSync(bytes, { maxOutputLength: LIMITE_DESCOMPRIMIDO }).toString("utf8")
      : Buffer.from(bytes).toString("utf8");
    json = JSON.parse(texto);
  } catch {
    return resposta(400, { erro: "corpo não é JSON (nem gzip de JSON)" });
  }

  const v = validarRetrato(json);
  if (!v.ok) return resposta(422, { erro: v.motivo });

  // Cada versão maior tem a sua chave (1.x e 2.x convivem na virada do coletor); a tela mostra a mais nova.
  const anterior = await lerGuardadoDa(v.maior);
  const novo = Date.parse(v.retrato.gerado_em);
  // Igual ou mais velho = reenvio ou rodada atrasada: não sobrescreve (ENVIO-DO-RETRATO.md, passo 5).
  if (anterior && Date.parse(anterior.gerado_em) >= novo) {
    return resposta(409, { erro: "retrato igual ou mais velho que o guardado", guardado_gerado_em: anterior.gerado_em });
  }

  const recebido_em = new Date().toISOString();
  await guardar(v.maior, { recebido_em, gerado_em: v.retrato.gerado_em, retrato: v.retrato });
  return resposta(200, { ok: true, versao: v.retrato.versao_do_contrato, gerado_em: v.retrato.gerado_em, recebido_em });
}
