import { entradasDoPeriodo, fimDoMes, mesAMes } from "./contas";
import type { LinhaDoExtrato, Visao } from "./tipos";

/**
 * Faturamento por área do escritório (18/10/2026), pelo advogado responsável. Cada sócio
 * responde por uma área; o que não tem sócio, ou é de outra área (Médico, Família, Consumidor…), aparece pela
 * área do caso, quando há, senão em "Área não identificada".
 */
export const AREA_DO_SOCIO: Readonly<Record<string, string>> = { Diego: "Imobiliário", Marcos: "Administrativo", Tiago: "Educacional" };
export const AREA_NAO_IDENTIFICADA = "Área não identificada";

/** De onde saiu a área da entrada: as três réguas do sócio, nesta ordem, depois a área do caso. */
export type ReguaDaArea = "advogado" | "quem_fechou" | "moskit" | "area_do_caso" | "nenhuma";

export const REGUA_DA_AREA: Record<ReguaDaArea, string> = {
  advogado: "advogado do caso",
  quem_fechou: "quem fechou",
  moskit: "Moskit",
  area_do_caso: "área do caso",
  nenhuma: "sem sócio e sem área",
};

export interface AreaDaEntrada {
  area: string;
  /** O sócio achado pelas réguas, mesmo quando a área vem do caso (conta como atribuído). */
  socio: string | null;
  regua: ReguaDaArea;
}

const SOCIOS = Object.keys(AREA_DO_SOCIO);
const AREAS_DOS_SOCIOS = Object.values(AREA_DO_SOCIO);
const chave = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
const AREA_CANONICA = new Map(AREAS_DOS_SOCIOS.map((a) => [chave(a), a]));

/** A área do caso, aparada; "imobiliario" vira "Imobiliário". null = não veio. */
function areaDoCaso(l: LinhaDoExtrato): string | null {
  const a = l.caso?.area?.trim();
  if (!a) return null;
  return AREA_CANONICA.get(chave(a)) ?? a;
}

export function areaDaEntrada(l: LinhaDoExtrato): AreaDaEntrada {
  const a = l.atribuicao;
  const passos: [ReguaDaArea, string | null | undefined][] = [
    ["advogado", a?.advogado],
    ["quem_fechou", a?.quem_fechou],
    ["moskit", a?.socio_moskit],
  ];
  const achado = passos.find(([, nome]) => !!nome && SOCIOS.includes(nome));
  const socio = achado?.[1] ?? null;
  const doCaso = areaDoCaso(l);
  // Caso de outra área: o dinheiro é daquela área, ainda que um sócio cuide dele.
  if (doCaso && !AREAS_DOS_SOCIOS.includes(doCaso)) return { area: doCaso, socio, regua: "area_do_caso" };
  if (achado && socio) return { area: AREA_DO_SOCIO[socio]!, socio, regua: achado[0] };
  if (doCaso) return { area: doCaso, socio: null, regua: "area_do_caso" };
  return { area: AREA_NAO_IDENTIFICADA, socio: null, regua: "nenhuma" };
}

/**
 * 2.6.0 (coletor v18, "Área das entradas"): a entrada do banco que estava sem área e o coletor ligou. O nome parecido com
 * o de UM contato pede CONFERÊNCIA; o mesmo CPF/CNPJ de um pagamento anterior (com uma área só) é seguro e só diz de
 * onde a área veio.
 */
export const LIGACOES = {
  nome_parecido: { texto: "pelo nome", conferir: true },
  mesmo_documento_antes: { texto: "pelo mesmo CPF/CNPJ de um pagamento anterior", conferir: false },
} as const;
export type Ligacao = keyof typeof LIGACOES;

export function ligadaPor(l: LinhaDoExtrato): Ligacao | null {
  const c = l.atribuicao?.ligada_por;
  return c && Object.hasOwn(LIGACOES, c) ? (c as Ligacao) : null;
}

/** {nome_parecido: 2} → "2 ligadas pelo nome — conferir"; nada ligado → null. */
export function seloDaLigacao(por: Partial<Record<Ligacao, number>>): string | null {
  const partes = (Object.keys(LIGACOES) as Ligacao[]).filter((k) => (por[k] ?? 0) > 0);
  if (!partes.length) return null;
  return partes
    .map((k, i) => {
      const n = por[k]!;
      const { texto, conferir } = LIGACOES[k];
      return `${n}${i === 0 ? ` ${n === 1 ? "ligada" : "ligadas"}` : ""} ${texto}${conferir ? " — conferir" : ""}`;
    })
    .join(" · ");
}

export interface LinhaDaArea {
  area: string;
  /** O sócio responsável pela área (só nas três); null nas outras. */
  socio: string | null;
  conta: { cents: number; pagamentos: number };
  /** 2.6.0: a parte desta área que o coletor v18 ligou (nome parecido, mesmo CPF/CNPJ de antes). */
  ligadas: { cents: number; pagamentos: number; por: Partial<Record<Ligacao, number>> };
  /** Quantas entradas caíram aqui por cada régua. */
  reguas: Partial<Record<ReguaDaArea, number>>;
}

export interface PorArea {
  linhas: LinhaDaArea[];
  total: { cents: number; pagamentos: number };
  /** Parte do valor (0 a 1) com sócio identificado por uma das três réguas. */
  atribuido: number;
  /** 2.6.0: o total que o coletor v18 ligou. */
  ligadas: { cents: number; pagamentos: number };
}

/** As áreas dos sócios primeiro (mesmo zeradas), as outras do maior para o menor e a não identificada no fim. */
export function porArea(entradas: LinhaDoExtrato[]): PorArea {
  const nova = (area: string, socio: string | null): LinhaDaArea => ({ area, socio, conta: { cents: 0, pagamentos: 0 }, ligadas: { cents: 0, pagamentos: 0, por: {} }, reguas: {} });
  const m = new Map<string, LinhaDaArea>(SOCIOS.map((s) => [AREA_DO_SOCIO[s]!, nova(AREA_DO_SOCIO[s]!, s)]));
  const total = { cents: 0, pagamentos: 0 };
  const ligadas = { cents: 0, pagamentos: 0 };
  let comSocio = 0;
  for (const l of entradas) {
    const e = areaDaEntrada(l);
    let linha = m.get(e.area);
    if (!linha) m.set(e.area, (linha = nova(e.area, null)));
    linha.conta.cents += l.valor_cents;
    linha.conta.pagamentos++;
    linha.reguas[e.regua] = (linha.reguas[e.regua] ?? 0) + 1;
    const como = e.regua !== "nenhuma" ? ligadaPor(l) : null;
    if (como) {
      linha.ligadas.cents += l.valor_cents;
      linha.ligadas.pagamentos++;
      linha.ligadas.por[como] = (linha.ligadas.por[como] ?? 0) + 1;
      ligadas.cents += l.valor_cents;
      ligadas.pagamentos++;
    }
    total.cents += l.valor_cents;
    total.pagamentos++;
    if (e.socio) comSocio += l.valor_cents;
  }
  const dosSocios = AREAS_DOS_SOCIOS.map((a) => m.get(a)!);
  const outras = [...m.values()]
    .filter((x) => !AREAS_DOS_SOCIOS.includes(x.area) && x.area !== AREA_NAO_IDENTIFICADA)
    .sort((a, b) => b.conta.cents - a.conta.cents || a.area.localeCompare(b.area, "pt-BR"));
  const naoIdentificada = m.get(AREA_NAO_IDENTIFICADA) ?? nova(AREA_NAO_IDENTIFICADA, null);
  return { linhas: [...dosSocios, ...outras, naoIdentificada], total, atribuido: total.cents > 0 ? comSocio / total.cents : 0, ligadas };
}

/** Os meses da janela por área, do mais novo ao mais velho (o mês atual vai até hoje). */
export function porAreaMesAMes(v: Visao, quantos = 13): { mes: string; p: PorArea }[] {
  return mesAMes(v, quantos).map((m, i) => ({
    mes: m.mes,
    p: porArea(entradasDoPeriodo(v, { de: `${m.mes}-01`, ate: i === 0 ? v.hoje : fimDoMes(m.mes) })),
  }));
}
