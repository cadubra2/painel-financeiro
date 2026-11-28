import { describe, expect, it } from "vitest";
import exemplo from "@/exemplo/retrato.exemplo.json";
import schema from "@/exemplo/retrato.schema.json";
import { validarRetrato } from "./validar";

/** Item que o coletor 1.3.0 manda quando DRIVE_DEDUCAO_NO_PAINEL=1 (dados FALSOS). */
const ITEM_DO_DRIVE = {
  id: "ar_EXEMPLODRV1",
  cliente_id: "cl_EXEMPLOCCCC",
  caso_id: null,
  origem: "drive_parcela_n_de_m",
  tipo_de_informacao: "deducao",
  rotulo: "Parcela 3 de 6 — Honorários (Drive)",
  valor_cents: 80_000,
  ja_recebido_cents: 0,
  vencimento: null,
  referencia_em: "2026-10-10",
  confianca: "provavel",
  evidencias: ["Drive, 1.Júlia › 09/2026 › Entradas: comprovante da parcela 2 de 6 (10/09)."],
};

const comDrive = (item: object) => ({ ...exemplo, versao_do_contrato: "1.3.0", a_receber: [...exemplo.a_receber, item] });

describe("validarRetrato — contrato 1.3.0 (Drive)", () => {
  it("o schema copiado é o 1.4.0 e traz as origens do Drive", () => {
    const texto = JSON.stringify(schema);
    expect(texto).toContain('"1.4.0"');
    expect(texto).toContain('"drive_parcela_n_de_m"');
    expect(texto).toContain('"drive_pagamento_parcial"');
  });

  it("aceita a dedução drive_parcela_n_de_m", () => {
    const r = validarRetrato(comDrive(ITEM_DO_DRIVE));
    expect(r.ok).toBe(true);
  });

  it("recusa a origem do Drive marcada como registrada ou certa", () => {
    expect(validarRetrato(comDrive({ ...ITEM_DO_DRIVE, tipo_de_informacao: "registrado", confianca: "certo" })).ok).toBe(false);
    expect(validarRetrato(comDrive({ ...ITEM_DO_DRIVE, confianca: "certo" })).ok).toBe(false);
  });

  it("1.4.0: aceita o restante de pagamento parcial (já recebido > 0) só como dedução", () => {
    const parcial = { ...ITEM_DO_DRIVE, origem: "drive_pagamento_parcial", valor_cents: 803_661, ja_recebido_cents: 700_000 };
    expect(validarRetrato({ ...comDrive(parcial), versao_do_contrato: "1.4.0" }).ok).toBe(true);
    expect(validarRetrato(comDrive({ ...parcial, tipo_de_informacao: "registrado", confianca: "certo" })).ok).toBe(false);
    expect(validarRetrato(comDrive({ ...parcial, confianca: "certo" })).ok).toBe(false);
  });

  it("encaixe genérico: outra origem drive_* entra só como dedução", () => {
    const parcial = { ...ITEM_DO_DRIVE, origem: "drive_outra_deducao" };
    expect(validarRetrato(comDrive(parcial)).ok).toBe(true);
    expect(validarRetrato(comDrive({ ...parcial, tipo_de_informacao: "registrado", confianca: "certo" })).ok).toBe(false);
    expect(validarRetrato(comDrive({ ...parcial, origem: "drive_" })).ok).toBe(false);
    expect(validarRetrato(comDrive({ ...parcial, origem: "drive_Com Espaco" })).ok).toBe(false);
  });

  it("continua recusando origem desconhecida fora do Drive", () => {
    expect(validarRetrato(comDrive({ ...ITEM_DO_DRIVE, origem: "planilha_qualquer_outra" })).ok).toBe(false);
  });
});
