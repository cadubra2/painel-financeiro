"use client";

import { useState, type ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/shadcn/toggle-group";

/**
 * Título + "segmento" que troca entre conteúdos prontos do servidor (ex.: De onde veio o dinheiro: área × tipo).
 * Sem JavaScript, aparece o primeiro.
 */
export function Alternar({ titulo, rotulo, opcoes }: { titulo: ReactNode; rotulo: string; opcoes: { chave: string; texto: string; conteudo: ReactNode }[] }) {
  const [ativo, setAtivo] = useState(opcoes[0]?.chave ?? "");
  const atual = opcoes.find((o) => o.chave === ativo) ?? opcoes[0];
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {titulo}
        {opcoes.length > 1 && (
          <ToggleGroup type="single" value={ativo} onValueChange={(x) => x && setAtivo(x)} aria-label={rotulo}>
            {opcoes.map((o) => (
              <ToggleGroupItem key={o.chave} value={o.chave}>
                {o.texto}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </div>
      <div className="mt-3">{atual?.conteudo}</div>
    </div>
  );
}
