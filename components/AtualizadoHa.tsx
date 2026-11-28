"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { haQuanto, quando } from "@/lib/formato";

/**
 * "Atualizado há X min". Conta o tempo sozinho e, quando o retrato é real,
 * pergunta ao servidor a cada 5 min se chegou um novo — se chegou, recarrega
 * os dados da tela sem perder a posição. Cada pergunta são 2 leituras no Blob
 * (plano Hobby: 10.000 operações simples por mês); a cada minuto, ~83 h de aba
 * aberta bloqueariam o Blob por 30 dias.
 */
const PERGUNTA_A_CADA_MS = 5 * 60_000;

/** O coletor v10 só manda quando o conteúdo muda, com um pulso a cada 60 min: parado = mais de 75 min sem nada. */
const PARADO_DEPOIS_DE_MIN = 75;
export function AtualizadoHa({ geradoEm, aoVivo }: { geradoEm: string; aoVivo: boolean }) {
  const router = useRouter();
  const [agora, setAgora] = useState<number | null>(null);

  useEffect(() => {
    const marcar = () => setAgora(Date.now());
    const primeiro = setTimeout(marcar, 0);
    const relogio = setInterval(marcar, 30_000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(relogio);
    };
  }, []);

  useEffect(() => {
    if (!aoVivo) return;
    const pergunta = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/retrato/estado", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { gerado_em: string | null };
        if (j.gerado_em && j.gerado_em !== geradoEm) router.refresh();
      } catch {
        /* sem rede: tenta na próxima */
      }
    }, PERGUNTA_A_CADA_MS);
    return () => clearInterval(pergunta);
  }, [aoVivo, geradoEm, router]);

  if (agora === null) return <span className="text-fraco">Retrato de {quando(geradoEm)}</span>;
  const minutos = (agora - Date.parse(geradoEm)) / 60_000;
  const velho = aoVivo && minutos > PARADO_DEPOIS_DE_MIN;
  return (
    <span className={velho ? "font-semibold text-ruim" : "text-fraco"} title={`Retrato montado em ${quando(geradoEm)}`}>
      Atualizado {haQuanto(geradoEm, agora)}
      {velho && " — o coletor parou de mandar"}
    </span>
  );
}
