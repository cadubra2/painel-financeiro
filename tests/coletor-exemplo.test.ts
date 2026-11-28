import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { deslocarMeses, lerCsvsDe, montarRetrato, prepararEnvio } from "@/coletor-exemplo/montar-retrato.mjs";
import { conferirAssinatura } from "@/lib/retrato/assinatura";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao } from "@/lib/visao";
import { calcularAgora } from "@/lib/visao/contas";
import { bancoXPlanilha } from "@/lib/visao/diferencas";

/** O coletor de exemplo: CSVs fictícios → retrato 2.5.0 assinado → o mesmo caminho do coletor de produção. */

const csvs = lerCsvsDe(join(process.cwd(), "coletor-exemplo", "dados"));
const AGORA = new Date("2026-11-20T15:00:00Z");

function visao(retrato: unknown) {
  const v = validarRetrato(retrato);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

describe("coletor de exemplo", () => {
  const retrato = montarRetrato(csvs, { agora: AGORA });

  it("o retrato passa na mesma validação da rota POST /api/retrato", () => {
    const v = validarRetrato(retrato);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.maior).toBe(2);
  });

  it("casa planilha × banco (mesmo valor, até 3 dias) e a planilha casada vira espelho, fora da soma", () => {
    const duarte = retrato.extrato.find((l: { id: string }) => l.id === "pe_EXEMPLO0004");
    expect(duarte.soma).toEqual({ na_soma: false, motivo_fora: "espelho_do_banco" });
    const banco = retrato.extrato.find((l: { id: string }) => l.id === duarte.conferencia.par_ids[0]);
    expect(banco.data).toBe("2026-11-06");
    expect(banco.conferencia).toMatchObject({ situacao: "conferido", par: "casou" });
  });

  it("linha da planilha depois de hoje é prevista; transação do banco depois de hoje não entra", () => {
    const prevista = retrato.extrato.find((l: { id: string }) => l.id === "pe_EXEMPLO0005");
    expect(prevista.soma).toEqual({ na_soma: false, motivo_fora: "prevista" });
    expect(retrato.extrato.some((l: { fonte: string; data: string }) => l.fonte === "mercado_pago" && l.data > "2026-11-20")).toBe(false);
  });

  it("no painel: entradas, despesas e a distribuição aos sócios à parte", () => {
    const v = visao(retrato);
    const a = calcularAgora(v);
    expect(a.mes.entradas).toBe(1_810_000);
    expect(a.mes.saidas).toBe(1_213_235);
    expect(a.mes.distribuicao).toBe(800_000);
    expect(a.nao_conferidas_do_mes.linhas).toBe(6);
  });

  it("na aba Diferenças, o que passou no banco e não está na planilha aparece com motivo", () => {
    const b = bancoXPlanilha(visao(retrato));
    expect(b.sem_explicacao).toEqual({ entradas: 0, saidas: 0 });
    expect(b.diferencas.length).toBeGreaterThan(0);
  });

  it("empurra as datas dos CSVs para o mês de hoje", () => {
    expect(deslocarMeses("2026-11-30", 3)).toBe("2027-02-28");
    const depois = montarRetrato(csvs, { agora: new Date("2027-03-20T15:00:00Z") });
    expect(depois.parametros.janela_ate).toBe("2027-03-20");
    expect(validarRetrato(depois).ok).toBe(true);
    expect(depois.extrato.every((l: { data: string }) => l.data.startsWith("2027-03"))).toBe(true);
  });

  it("assina o envio do jeito que a rota confere (HMAC sobre carimbo + corpo gzip)", () => {
    const segredo = "s".repeat(48);
    const agoraS = Math.floor(AGORA.getTime() / 1000);
    const { corpo, cabecalhos } = prepararEnvio(retrato, segredo, agoraS);
    expect(corpo[0]).toBe(0x1f);
    const ok = conferirAssinatura({ segredo, carimbo: cabecalhos["x-retrato-carimbo"], assinatura: cabecalhos["x-retrato-assinatura"], corpo, agoraS });
    expect(ok).toEqual({ ok: true });
    expect(() => prepararEnvio(retrato, "curto")).toThrow();
  });
});
