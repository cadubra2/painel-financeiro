"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/shadcn/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/shadcn/toggle-group";
import { reais, reaisCompacto } from "@/lib/formato";
import type { PontoDoMes } from "@/lib/visao/painel-de-bordo";

const config: ChartConfig = {
  entrou: { label: "Entrou", color: "var(--serie-entrou)" },
  despesas: { label: "Despesas", color: "var(--serie-despesas)" },
  distribuicao: { label: "Aos sócios (à parte)", color: "var(--serie-socios)" },
};

const CELULAR = "(max-width: 639px)";
const assinarCelular = (avisar: () => void) => {
  const m = window.matchMedia(CELULAR);
  m.addEventListener("change", avisar);
  return () => m.removeEventListener("change", avisar);
};
const ehCelular = () => window.matchMedia(CELULAR).matches;

/**
 * Entrou × despesas, mês a mês (6 ou 13 meses). A distribuição aos sócios é uma barra LISTRADA à parte: não está nas
 * despesas. "Ver em tabela" (a tabela de sempre, com o BI e os links) vem pronta do servidor.
 */
export function GraficoDosMeses({ pontos, ateHoje, tabela }: { pontos: PontoDoMes[]; ateHoje: string; tabela: ReactNode }) {
  // No celular, 13 meses × 3 barras ficam finas demais: começa com 6 (até a pessoa escolher).
  const celular = useSyncExternalStore(assinarCelular, ehCelular, () => false);
  const [escolha, setN] = useState<"6" | "13" | null>(null);
  const n = escolha ?? (celular ? "6" : "13");
  const listra = `listra-${useId().replace(/:/g, "")}`;
  const dados = pontos.slice(-Number(n));
  const temSocios = dados.some((p) => p.distribuicao > 0);
  const resumo = dados.map((p) => `${p.rotulo}: entrou ${reaisCompacto(p.entrou)}, despesas ${reaisCompacto(p.despesas)}`).join("; ");

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-texto">Entrou × despesas, mês a mês</h2>
        <ToggleGroup type="single" value={n} onValueChange={(x) => x && setN(x as "6" | "13")} aria-label="Quantos meses">
          <ToggleGroupItem value="6">6 meses</ToggleGroupItem>
          <ToggleGroupItem value="13">13 meses</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fraco" aria-label="Legenda">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-sm bg-serie-entrou" />
          Entrou
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-sm bg-serie-despesas" />
          Despesas
        </li>
        {temSocios && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="listrado inline-block size-2.5 rounded-sm" />
            Aos sócios (à parte)
          </li>
        )}
      </ul>
      <div role="img" aria-label={`Gráfico de barras. ${resumo}.`} className="mt-2">
        <ChartContainer config={config} className="h-64 sm:h-72">
          <BarChart data={dados} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap={dados.length > 8 ? "18%" : "28%"}>
            <defs>
              <pattern id={listra} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
                <rect width="5" height="5" fill="transparent" />
                <rect width="3" height="5" fill="var(--color-distribuicao)" />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="rotulo" tickLine={false} axisLine={false} tickMargin={6} interval={0} fontSize={11} />
            <YAxis tickLine={false} axisLine={false} width={88} fontSize={11} tickFormatter={(c: number) => reaisCompacto(c)} />
            <ChartTooltip
              cursor
              content={(p) => (
                <ChartTooltipContent
                  active={p.active}
                  payload={p.payload as never}
                  label={p.label}
                  formatter={reais}
                  labelFormatter={(_l, payload) => {
                    const x = (payload[0]?.payload ?? null) as PontoDoMes | null;
                    return x ? `${x.rotulo}${x.parcial ? ` (até ${ateHoje})` : ""}` : null;
                  }}
                />
              )}
            />
            <Bar dataKey="entrou" fill="var(--color-entrou)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="despesas" fill="var(--color-despesas)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
            {temSocios && <Bar dataKey="distribuicao" fill={`url(#${listra})`} stroke="var(--color-distribuicao)" strokeWidth={1.2} isAnimationActive={false} />}
          </BarChart>
        </ChartContainer>
      </div>
      {tabela}
    </div>
  );
}
