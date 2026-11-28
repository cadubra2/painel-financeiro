/**
 * O 404 único do painel: o mesmo corpo para endereço inexistente, tela sem
 * cookie, API sem cookie e token errado — comparar respostas não revela nada.
 */
export const CORPO_404 =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>404: Not Found</title></head><body><h1>404</h1><p>Not Found</p></body></html>';

export function respostaNaoEncontrado(): Response {
  return new Response(CORPO_404, {
    status: 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
      "referrer-policy": "no-referrer",
    },
  });
}
