# Envio do retrato (coletor → painel)

O painel não acessa banco, planilha nem WhatsApp. Quem lê as fontes é o **coletor**, que roda agendado
(a cada 5 minutos) num servidor próprio, monta um **retrato** (um JSON com tudo o que as telas precisam)
e o **empurra** para o painel. A versão de exemplo do coletor está em [`coletor-exemplo/`](../coletor-exemplo).

## Passo a passo

1. O coletor monta o retrato no contrato atual (`versao_do_contrato` 2.x; o painel ainda aceita o 1.x).
2. Comprime o JSON com gzip.
3. Assina: `assinatura = HMAC-SHA256(segredo, carimbo + "." + corpo_gzip)`, em hexadecimal.
4. Envia `POST /api/retrato` com:
   - `x-retrato-carimbo`: segundos Unix do envio;
   - `x-retrato-assinatura`: `sha256=<assinatura>`;
   - corpo: os bytes do gzip (JSON puro também é aceito).
5. O painel responde:

| Status | Quando |
|---|---|
| 200 | assinatura certa, retrato válido e mais novo que o guardado: passa a ser o retrato da tela |
| 401 | sem assinatura, assinatura errada, segredo não configurado ou carimbo fora da janela de 5 min (reenvio de pedido velho) |
| 409 | retrato igual ou mais velho que o guardado (reentrega ou rodada atrasada): nada é sobrescrito |
| 413 | corpo maior que 4 MB |
| 422 | não passa na validação do contrato (o motivo nunca ecoa o conteúdo) |

## Garantias

- **Integridade e autenticidade:** só quem tem o segredo consegue publicar; a comparação é em tempo constante.
- **Sem replay:** o carimbo vale por 5 minutos.
- **Idempotência:** o painel guarda só o último retrato de cada versão maior e ignora o que não for mais novo.
- **Minimização (LGPD):** o retrato leva nome e valor, mas nunca CPF/CNPJ, endereço, e-mail, telefone inteiro
  ou texto de conversa.

## Versões do contrato

As versões menores só **acrescentam** campos (2.1 por sócio, 2.3 modo "só o grupo", 2.4 saldo e taxa do
Mercado Pago, 2.5 distribuição aos sócios, 2.6 área ligada pelo coletor, 2.7 data de liberação das vendas).
Campo novo torto vira `null` em vez de derrubar o retrato inteiro. O esquema completo está em
[`exemplo/retrato.schema-2.0.json`](../exemplo/retrato.schema-2.0.json) e a validação usada pela rota em
[`lib/retrato/validar-2.ts`](../lib/retrato/validar-2.ts).
