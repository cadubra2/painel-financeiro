"use client";

import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui `chart` (MIT), adaptado ao Recharts 3 e aos tokens do painel. O `config` dá a cada série um rótulo e uma
 * cor (variável CSS); o contêiner publica as cores como `--color-<chave>`, que os gráficos usam em `fill`/`stroke`.
 */

export type ChartConfig = Record<string, { label: string; color: string }>;

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null);

export function useChart() {
  const c = React.useContext(ChartContext);
  if (!c) throw new Error("useChart precisa estar dentro de <ChartContainer />");
  return c;
}

function ChartContainer({
  id,
  className,
  children,
  config,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig;
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
}) {
  const unico = React.useId();
  const chartId = `chart-${id || unico.replace(/:/g, "")}`;
  const cores = Object.fromEntries(Object.entries(config).map(([k, v]) => [`--color-${k}`, v.color])) as React.CSSProperties;
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        style={cores}
        className={cn(
          "flex w-full justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-fraco [&_.recharts-cartesian-grid_line]:stroke-grade [&_.recharts-surface]:outline-hidden [&_.recharts-tooltip-cursor]:fill-superficie-2",
          className,
        )}
        {...props}
      >
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

const ChartTooltip = RechartsPrimitive.Tooltip;

type ItemDoTooltip = { dataKey?: string | number | ((o: unknown) => unknown); name?: string | number; value?: unknown; color?: string; payload?: unknown };

/** A caixa que aparece ao passar o mouse (ou tocar): o rótulo e cada série com o valor já formatado. */
function ChartTooltipContent({
  active,
  payload,
  label,
  formatter,
  labelFormatter,
  esconder = [],
}: {
  active?: boolean;
  payload?: readonly ItemDoTooltip[];
  label?: string | number;
  formatter: (valor: number) => string;
  labelFormatter?: (label: string | number | undefined, payload: readonly ItemDoTooltip[]) => React.ReactNode;
  /** Séries que não vão para a caixa. */
  esconder?: string[];
}) {
  const { config } = useChart();
  if (!active || !payload?.length) return null;
  const itens = payload.filter((p) => typeof p.dataKey === "string" && !esconder.includes(p.dataKey) && typeof p.value === "number");
  if (itens.length === 0) return null;
  return (
    <div className="grid min-w-36 gap-1 rounded-xl border border-borda bg-superficie px-3 py-2 text-xs text-texto shadow-lg">
      <p className="font-semibold">{labelFormatter ? labelFormatter(label, payload) : label}</p>
      {itens.map((p) => {
        const chave = p.dataKey as string;
        const c = config[chave];
        return (
          <p key={chave} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-fraco">
              <span aria-hidden className={cn("inline-block size-2.5 rounded-sm", chave === "distribuicao" && "listrado")} style={chave === "distribuicao" ? undefined : { background: c?.color ?? p.color }} />
              {c?.label ?? p.name}
            </span>
            <span className="numero font-semibold">{formatter(p.value as number)}</span>
          </p>
        );
      })}
    </div>
  );
}

export { ChartContainer, ChartTooltip, ChartTooltipContent };
