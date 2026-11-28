import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import exemplo from "@/exemplo/retrato.exemplo.json";
import { cookieConfere, tokenConfere, tokenDoAmbiente, valorDoCookie } from "@/lib/link";
import { limparNome, mesAnterior } from "@/lib/caixa";
import { analisar } from "@/lib/regras";
import { deRetrato } from "@/lib/regras/de-retrato";
import { assinar, conferirAssinatura } from "@/lib/retrato/assinatura";
import { validarRetrato } from "@/lib/retrato/validar";

const SEGREDO = "a".repeat(64);
const AGORA = 1_800_000_000;

describe("assinatura HMAC do envio", () => {
  const corpo = gzipSync(Buffer.from(JSON.stringify(exemplo)));
  const carimbo = String(AGORA);
  const assinatura = `sha256=${assinar(SEGREDO, carimbo, corpo)}`;

  it("aceita o corpo assinado do jeito do coletor", () => {
    expect(conferirAssinatura({ segredo: SEGREDO, carimbo, assinatura, corpo, agoraS: AGORA + 10 })).toEqual({ ok: true });
  });
  it("recusa corpo alterado", () => {
    const outro = Buffer.concat([corpo, Buffer.from(" ")]);
    expect(conferirAssinatura({ segredo: SEGREDO, carimbo, assinatura, corpo: outro, agoraS: AGORA }).ok).toBe(false);
  });
  it("recusa segredo errado", () => {
    expect(conferirAssinatura({ segredo: "b".repeat(64), carimbo, assinatura, corpo, agoraS: AGORA }).ok).toBe(false);
  });
  it("recusa carimbo fora da janela de 5 min (reenvio de pedido velho)", () => {
    expect(conferirAssinatura({ segredo: SEGREDO, carimbo, assinatura, corpo, agoraS: AGORA + 301 }).ok).toBe(false);
  });
  it("recusa sem assinatura, sem carimbo e sem segredo configurado", () => {
    expect(conferirAssinatura({ segredo: SEGREDO, carimbo, assinatura: null, corpo, agoraS: AGORA }).ok).toBe(false);
    expect(conferirAssinatura({ segredo: SEGREDO, carimbo: null, assinatura, corpo, agoraS: AGORA }).ok).toBe(false);
    expect(conferirAssinatura({ segredo: undefined, carimbo, assinatura, corpo, agoraS: AGORA }).ok).toBe(false);
  });
});

describe("link secreto", () => {
  const TOKEN = "t".repeat(40);
  const OUTRO = "u".repeat(40);

  it("sem token configurado (ou curto demais), ninguém entra — falha fechada", () => {
    expect(tokenDoAmbiente(undefined)).toBeNull();
    expect(tokenDoAmbiente("curto")).toBeNull();
    expect(tokenDoAmbiente("x".repeat(31))).toBeNull();
    expect(tokenConfere(TOKEN, null)).toBe(false);
    expect(cookieConfere(valorDoCookie(TOKEN), null)).toBe(false);
  });
  it("aceita só o token exato", () => {
    expect(tokenConfere(TOKEN, TOKEN)).toBe(true);
    expect(tokenConfere(TOKEN.slice(0, -1), TOKEN)).toBe(false);
    expect(tokenConfere(`${TOKEN}x`, TOKEN)).toBe(false);
    expect(tokenConfere("", TOKEN)).toBe(false);
    expect(tokenConfere(null, TOKEN)).toBe(false);
  });
  it("o cookie é assinado com o token: trocar o token invalida os cookies antigos", () => {
    const cookie = valorDoCookie(TOKEN);
    expect(cookieConfere(cookie, TOKEN)).toBe(true);
    expect(cookieConfere(cookie, OUTRO)).toBe(false);
    expect(cookieConfere(valorDoCookie(OUTRO), OUTRO)).toBe(true);
  });
  it("o cookie não é o token (vazar o cookie não revela o link)", () => {
    expect(valorDoCookie(TOKEN)).not.toContain(TOKEN);
    expect(cookieConfere(TOKEN, TOKEN)).toBe(false);
  });
});

describe("validação do retrato", () => {
  it("o exemplo do Dados passa", () => {
    expect(validarRetrato(exemplo).ok).toBe(true);
  });
  it("recusa versão maior que não conhece, e corpo 1.x com versão 2", () => {
    expect(validarRetrato({ ...exemplo, versao_do_contrato: "3.0.0" }).ok).toBe(false);
    expect(validarRetrato({ ...exemplo, versao_do_contrato: "2.0.0" }).ok).toBe(false);
    expect(validarRetrato({ ...exemplo, versao_do_contrato: "um" }).ok).toBe(false);
  });
  it("1.1.0: recusa dedução com confiança 'certo' e registrado com outra confiança", () => {
    const base = exemplo.a_receber;
    const deducao = base.find((a) => a.tipo_de_informacao === "deducao");
    const registrado = base.find((a) => a.tipo_de_informacao === "registrado");
    expect(deducao && registrado).toBeTruthy();
    expect(validarRetrato({ ...exemplo, a_receber: [{ ...deducao, confianca: "certo" }] }).ok).toBe(false);
    expect(validarRetrato({ ...exemplo, a_receber: [{ ...registrado, confianca: "provavel" }] }).ok).toBe(false);
    expect(validarRetrato({ ...exemplo, a_receber: [{ ...registrado, tipo_de_informacao: "deducao" }] }).ok).toBe(false);
  });
  it("1.2.0: aceita conexao_do_banco ausente, null ou preenchida", () => {
    const conexao = {
      provedor: "pluggy", conector: "MeuPluggy", lida_em: "2026-10-16T02:00:00Z", falha_na_leitura: null,
      status: "UPDATED", execution_status: "SUCCESS", erro_codigo: null, ultima_atualizacao_em: "2026-10-14T02:00:00Z",
      proxima_sincronizacao_em: null, consentimento_expira_em: null, produtos: { conta: null, cartao: null },
      precisa_reconectar: true, motivos: ["sem_atualizacao_ha_36h"], o_que_fazer: "Reconectar o Mercado Pago em meu.pluggy.ai",
    };
    expect(validarRetrato({ ...exemplo, versao_do_contrato: "1.2.0", conexao_do_banco: conexao }).ok).toBe(true);
    expect(validarRetrato({ ...exemplo, versao_do_contrato: "1.2.0", conexao_do_banco: null }).ok).toBe(true);
    expect(validarRetrato({ ...exemplo, conexao_do_banco: { ...conexao, precisa_reconectar: "sim" } }).ok).toBe(false);
  });
  it("recusa forma errada sem ecoar o conteúdo", () => {
    const r = validarRetrato({ ...exemplo, a_receber: [{ id: "x", cliente_id: "Fulana Exemplo" }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).not.toContain("Fulana");
  });
});

describe("datas e nomes", () => {
  it("limpa o nome da conta", () => {
    expect(limparNome("CO - Salários")).toBe("Salários");
    expect(limparNome("CO__Custos_Operacionais")).toBe("Custos Operacionais");
  });
  it("vira de ano direito", () => {
    expect(mesAnterior("2026-01")).toBe("2025-12");
    expect(mesAnterior("2026-03", 3)).toBe("2025-12");
  });
});

describe("regras com o exemplo", () => {
  it("rodam sem erro e devolvem fila e avisos", () => {
    const v = validarRetrato(exemplo);
    if (!v.ok || v.maior !== 1) throw new Error("o exemplo 1.x não passou");
    const a = analisar(deRetrato(v.retrato));
    expect(Array.isArray(a.quem_cobrar)).toBe(true);
    expect(Array.isArray(a.o_que_melhorar.alertas)).toBe(true);
  });
});
