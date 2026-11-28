"use client";

import type { ReactNode } from "react";
import { Area, ComposedChart, CartesianGrid, Line, ReferenceDot, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/shadcn/chart";
import { reais, reaisCompacto } from "@/lib/formato";
import type { DiaDoMes } from "@/lib/visao/painel-de-bordo";

const config: ChartConfig = {
  acumulado: { label: "Recebido no mês", color: "var(--serie-entrou)" },
  ritmo: { label: "No ritmo de hoje", color: "var(--serie-entrou)" },
  meta: { label: "Meta (pelo calendário)", color: "var(--referencia)" },
};

/** 0 até um topo redondo, em 4 degraus (R$ 0, 30 mil, 60 mil…), para o eixo não mostrar "R$ 102,1 mil". */
function escalaRedonda(maximo: number): number[] {
  const bruto = maximo / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((x) => x * potencia).find((x) => x >= bruto) ?? 10 * potencia;
  return [0, 1, 2, 3, 4].map((i) => i * passo);
}

/**
 * Recebimentos do mês, dia a dia (acumulado), com a linha do ritmo até o fim do mês e, quando há meta, a reta da meta
 * pelo calendário. Sem meta, a reta some e o resto fica igual.
 */
export function GraficoDoMes({
  dias,
  diaDeHoje,
  meta,
  projecao,
  tabela,
}: {
  dias: DiaDoMes[];
  diaDeHoje: number;
  meta: number | null;
  projecao: number | null;
  tabela: ReactNode;
}) {
  const n = dias.length;
  const hoje = dias[diaDeHoje - 1]?.acumulado ?? 0;
  const dados = dias.map((d) => ({
    dia: d.dia,
    acumulado: d.acumulado ?? undefined,
    meta: meta !== null ? Math.round((meta * d.dia) / n) : undefined,
    ritmo: projecao !== null && d.dia >= diaDeHoje ? Math.round(hoje + ((projecao - hoje) * (d.dia - diaDeHoje)) / Math.max(1, n - diaDeHoje)) : undefined,
  }));
  const escala = escalaRedonda(Math.max(meta ?? 0, projecao ?? 0, hoje, 1) * 1.04);
  const ticks = [1, 5, 10, 15, 20, 25, n].filter((x, i, a) => x <= n && a.indexOf(x) === i);
  const resumo = `Recebido até o dia ${diaDeHoje}: ${reaisCompacto(hoje)}${projecao !== null ? `; no ritmo de hoje fecha perto de ${reaisCompacto(projecao)}` : ""}${meta !== null ? `; meta ${reaisCompacto(meta)}` : ""}.`;

  return (
    <div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fraco" aria-label="Legenda">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block h-0.5 w-4 bg-serie-entrou" />
          Recebido no mês
        </li>
        {projecao !== null && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block w-4 border-t-2 border-dotted border-serie-entrou" />
            No ritmo de hoje
          </li>
        )}
        {meta !== null && (
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block w-4 border-t-2 border-dashed border-referencia" />
            Meta pelo calendário
          </li>
        )}
      </ul>
      <div role="img" aria-label={`Gráfico dos recebimentos do mês, dia a dia. ${resumo}`} className="mt-2">
        <ChartContainer config={config} className="h-56 sm:h-64">
          <ComposedChart data={dados} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="dia" type="number" domain={[1, n]} ticks={ticks} tickLine={false} axisLine={false} tickMargin={6} fontSize={11} />
            <YAxis tickLine={false} axisLine={false} width={88} fontSize={11} domain={[0, escala.at(-1)!]} ticks={escala} tickFormatter={(c: number) => reaisCompacto(c)} />
            <ChartTooltip
              content={(p) => (
                <ChartTooltipContent active={p.active} payload={p.payload as never} label={p.label} formatter={reais} labelFormatter={(l) => `Dia ${l}`} />
              )}
            />
            <Area dataKey="acumulado" type="monotone" stroke="var(--color-acumulado)" strokeWidth={2} fill="var(--color-acumulado)" fillOpacity={0.14} isAnimationActive={false} connectNulls={false} />
            {projecao !== null && <Line dataKey="ritmo" type="linear" stroke="var(--color-ritmo)" strokeWidth={2} strokeDasharray="2 4" dot={false} isAnimationActive={false} />}
            {meta !== null && <Line dataKey="meta" type="linear" stroke="var(--color-meta)" strokeWidth={1.5} strokeDasharray="6 4" dot={false} isAnimationActive={false} />}
            <ReferenceDot x={diaDeHoje} y={hoje} r={4} fill="var(--color-acumulado)" stroke="var(--superficie)" strokeWidth={2} />
          </ComposedChart>
        </ChartContainer>
      </div>
      {tabela}
    </div>
  );
}
