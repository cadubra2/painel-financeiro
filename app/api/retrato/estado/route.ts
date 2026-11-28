import { notFound } from "next/navigation";
import { lerGuardado } from "@/lib/retrato/guarda";
import { temAcesso } from "@/lib/sessao";

/** Só a hora do último retrato — a tela usa para se atualizar sozinha. Sem o cookie do link: 404. */
export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await temAcesso())) notFound();
  const g = await lerGuardado();
  return Response.json(
    { gerado_em: g?.gerado_em ?? null, recebido_em: g?.recebido_em ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}
