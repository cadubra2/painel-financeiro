import { describe, expect, it } from "vitest";
import exemplo25 from "@/exemplo/retrato.exemplo-2.5.json";
import { validarRetrato } from "@/lib/retrato/validar";
import { paraVisao } from "@/lib/visao";
import { calcularAgora } from "@/lib/visao/contas";
import { jaVendido, serieDosMeses } from "@/lib/visao/painel-de-bordo";

/**
 * A versão 2 da Agora tem de funcionar com o retrato que chega HOJE (2.4.0, sem a distribuição) e com o 2.5.0 do
 * coletor v17 (ainda não instalado), sem 422 e sem quebrar. Exemplo FALSO: exemplo/retrato.exemplo-2.5.json
 * (scripts/gerar-exemplo-2.5.mjs).
 */

const copia = () => JSON.parse(JSON.stringify(exemplo25)) as typeof exemplo25 & Record<string, unknown>;

function visaoDe(bruto: unknown) {
  const v = validarRetrato(bruto);
  if (!v.ok) throw new Error(v.motivo);
  return paraVisao(v);
}

describe("o exemplo 2.5.0 (falso) da demonstração", () => {
  const v = visaoDe(exemplo25);

  it("passa na validação e chega à tela como 2.5.0", () => {
    expect(v.versao).toBe("2.5.0");
    expect(v.maior).toBe(2);
    expect(v.hoje).toBe("2026-11-17");
  });

  it("13 meses de série e a distribuição de novembro à parte", () => {
    const s = serieDosMeses(v);
    expect(s).toHaveLength(13);
    expect(s.at(-1)!.distribuicao).toBe(1_820_000 + 1_260_000 + 1_240_000);
    expect(s.find((m) => m.mes === "2026-07")!.distribuicao).toBe(3_000_000);
    expect(calcularAgora(v).distribuicao_do_mes.linhas).toBe(3);
  });

  it("nenhum nome que não seja 'Cliente X' nas pessoas do extrato", () => {
    expect(v.extrato.every((l) => !l.pessoa?.nome || /^Cliente [A-Z]$/.test(l.pessoa.nome))).toBe(true);
  });

  it("traz o 'a liberar' do Mercado Pago", () => {
    expect(jaVendido(v).a_liberar).toBe(590_000);
  });
});

describe("o mesmo retrato como 2.4.0 (o de hoje, sem a distribuição)", () => {
  const r = copia();
  r.versao_do_contrato = "2.4.0";
  for (const t of r.extrato as Record<string, unknown>[]) delete t.distribuicao_aos_socios;
  const v = visaoDe(r);

  it("passa (sem 422) e a tela monta", () => {
    expect(v.versao).toBe("2.4.0");
    expect(serieDosMeses(v)).toHaveLength(13);
  });

  it("sem a marca do coletor, o Pix aos sócios sem categoria volta a ser despesa; o lançado como dividendos continua à parte", () => {
    const nov = serieDosMeses(v).at(-1)!;
    expect(nov.distribuicao).toBe(0);
    expect(serieDosMeses(v).find((m) => m.mes === "2026-07")!.distribuicao).toBe(3_000_000);
  });

  it("sem o saldo do Mercado Pago (chave desligada), o 'já vendido' diz que não sabe", () => {
    const sem = copia();
    sem.versao_do_contrato = "2.4.0";
    delete (sem as Record<string, unknown>).saldo_do_mercado_pago;
    expect(jaVendido(visaoDe(sem)).a_liberar).toBeNull();
  });
});
