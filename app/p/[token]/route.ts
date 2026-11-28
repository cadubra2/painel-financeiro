import { DURACAO_DO_COOKIE_S, NOME_DO_COOKIE, tokenConfere, tokenDoAmbiente, valorDoCookie } from "@/lib/link";
import { respostaNaoEncontrado } from "@/lib/nao-encontrado";

/**
 * /p/<token>: a porta do link secreto. Token certo → grava o cookie e manda
 * para o painel. Token errado (ou nenhum configurado) → 404, como qualquer
 * endereço que não existe.
 */
export const dynamic = "force-dynamic";

/**
 * Página intermediária: o meta refresh leva sozinho para "/"; o botão fica para
 * quando o navegador embutido (WhatsApp, Instagram) não segue o refresh. Nunca
 * repete o token (o endereço da barra já o tem; Referrer-Policy: no-referrer).
 */
const PAGINA = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="refresh" content="0;url=/">
<title>Painel Financeiro</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    background: #f6f5f2; color: #1c2430; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 26rem; padding: 24px 16px; text-align: center; }
  a { display: flex; align-items: center; justify-content: center; min-height: 52px; padding: 0 24px;
    border-radius: 10px; background: #1f3a5f; color: #fff; font-size: 18px; font-weight: 600; text-decoration: none; }
  a:focus-visible { outline: 3px solid #b8892b; outline-offset: 3px; }
  p { margin: 20px 0 0; font-size: 15px; color: #4a5361; }
</style>
</head>
<body>
<main>
  <a href="/">Abrir o painel</a>
  <p>Se aparecer página não encontrada, abra este link no navegador do celular (Chrome/Safari), não dentro do WhatsApp.</p>
</main>
</body>
</html>`;

export async function GET(_req: Request, ctx: RouteContext<"/p/[token]">) {
  const { token: candidato } = await ctx.params;
  const token = tokenDoAmbiente();
  if (!token || !tokenConfere(candidato, token)) return respostaNaoEncontrado();
  // SameSite=Lax, não Strict (16/10/2026: a gestão abriu pelo celular e deu 404). Quem chega por um
  // link do WhatsApp/Instagram ou pelo Safari do iPhone vem "de outro site"; com Strict, o navegador
  // pode não mandar o cookie nem na navegação seguinte (meta refresh), e "/" sem cookie é 404.
  // Lax é seguro AQUI porque o cookie só abre LEITURA: as telas e o /api/retrato/estado são GET, não há
  // Server Actions, e a única escrita (POST /api/retrato) é autenticada por HMAC e ignora o cookie.
  // Lax continua sem mandar o cookie em POST, iframe, fetch ou imagem vindos de outro site; e outro site
  // não consegue LER a resposta de um GET nosso (mesma origem), então o que sobra é abrir o painel.
  const cookie = [
    `${NOME_DO_COOKIE}=${valorDoCookie(token)}`,
    "Path=/",
    `Max-Age=${DURACAO_DO_COOKIE_S}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ].join("; ");
  return new Response(PAGINA, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "set-cookie": cookie,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
