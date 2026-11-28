# Painel Financeiro

Painel web, só leitura, que junta num lugar só o dinheiro que passou no banco, o que foi lançado na planilha
oficial e o que a equipe avisou no WhatsApp, e mostra na hora o que falta lançar, o que não fecha e quanto
entrou por área.

> Versão de portfólio de um sistema desenvolvido para um escritório de advocacia. Todos os dados, nomes e
> números aqui são fictícios.

## O problema

O financeiro do escritório vivia espalhado: recebimentos no Mercado Pago (Pix, cartão, boleto), despesas na
conta e no cartão, uma planilha oficial lançada à mão em lote (até uma semana depois) e comprovantes jogados
num grupo do WhatsApp. Para saber "quanto entrou este mês" ou "o que ainda não foi lançado", alguém precisava
cruzar tudo à mão, e os sócios só viam o número quando a conferência terminava.

## A solução

Um **coletor** agendado lê todas as fontes e monta um **retrato** do financeiro; o **painel** recebe esse
retrato, confere a assinatura e mostra tudo cru e ao vivo, cada linha dizendo de onde veio e se já foi conferida.

- **Agora (painel de bordo):** entrou, despesas, resultado e distribuição aos sócios do mês, com a minilinha de
  13 meses, ritmo diário contra o mês passado, meta do mês (opcional), "já vendido, cai depois" (o que o
  Mercado Pago ainda vai liberar) e de onde veio o dinheiro.
- **Lançado × falta lançar:** reparte o que entrou e saiu em *lançado*, *passou no banco e falta lançar*,
  *assinaturas que vão numa linha só no fim do mês* e *contado duas vezes*. As quatro partes sempre somam o total.
- **Diferenças (banco × planilha):** cada diferença do mês com o motivo e o que fazer: falta lançar, data
  diferente, centavos de arredondamento, fatura do cartão, linha em dobro na planilha, Pix aos sócios sem par…
- **Extrato:** tabela com busca e filtros (fonte, período, entrada/saída, conferência, soma, categoria,
  cliente, advogado, área), totais do filtro e endereço que guarda os filtros.
- **Entradas por área e por sócio**, saídas, a receber (informativo) e **saúde dos dados** (quando cada fonte
  foi lida pela última vez, o que ficou fora da soma e por quê).
- **Distribuição aos sócios não é despesa:** sai do "Saiu" e do resultado e aparece à parte.
- Tema claro e escuro, gráficos com "ver em tabela", alvos de toque de 44 px e nada de rolagem lateral no celular.

## Arquitetura

```mermaid
flowchart LR
  subgraph Fontes
    MP[Mercado Pago<br/>API]
    BC[Conta e cartão<br/>agregador bancário]
    PL[Planilha oficial<br/>Entradas / Saídas]
    WA[Grupo do WhatsApp<br/>do financeiro]
  end
  subgraph Servidor["Servidor do coletor (cron 5 min)"]
    C[Coletor<br/>monta e valida o retrato]
  end
  subgraph Vercel
    API["POST /api/retrato<br/>HMAC + janela 5 min + versão"]
    B[(Vercel Blob privado<br/>só o último retrato)]
    V[lib/visao<br/>traduz 1.x e 2.x]
    T[Telas Next.js<br/>Server Components]
  end
  MP --> C
  BC --> C
  PL --> C
  WA --> C
  C -- "gzip + x-retrato-assinatura" --> API
  API --> B
  B --> V --> T
  U((Sócios)) -- "/p/&lt;token&gt; → cookie" --> T
```

Decisões técnicas importantes:

- **Push assinado com HMAC, não pull.** O painel nunca conecta no banco nem no servidor do coletor. O coletor
  assina `carimbo + "." + corpo_gzip` com HMAC-SHA256; o painel confere em tempo constante, recusa carimbo fora
  da janela de 5 minutos (sem replay) e retrato igual ou mais velho que o guardado (idempotência, 409).
  Protocolo em [`docs/ENVIO-DO-RETRATO.md`](docs/ENVIO-DO-RETRATO.md).
- **Contrato versionado e tolerante.** Zod valida o que as telas usam; versões menores só acrescentam campos, e
  campo novo torto vira `null` em vez de derrubar o retrato. 1.x e 2.x convivem (cada versão maior na sua chave
  do Blob), o que permitiu trocar o coletor sem parar o painel.
- **As telas leem a Visão, nunca o retrato.** `lib/visao/de-1x.ts` e `de-2x.ts` traduzem cada versão para um
  formato único; todas as somas saem de `lib/visao/contas.ts`, e os gráficos só desenham o que ela já somou.
- **Conciliação em duas camadas.** O coletor casa banco × planilha; o painel só *sobe* a conferência
  (`lib/visao/regua-da-planilha.ts`), nunca rebaixa: Pix e boleto um para um (mesmo valor, ±3 dias, até
  R$ 0,05 de arredondamento com nota), compra no cartão contra a linha no vencimento da fatura, e assinaturas
  recorrentes pela soma das liberações do mês contra uma linha no último dia. Possível dobra entre duas fontes do
  banco é **marcada, nunca descontada** em silêncio.
- **Acesso por link secreto, falha fechada.** `/p/<token>` grava um cookie `__Host-` HttpOnly que é
  `HMAC(token)` (trocar o token derruba todos os acessos). Sem cookie, **tudo** responde o mesmo 404 (telas, API,
  arquivos e token errado), para não anunciar que o painel existe; `noindex`, `no-referrer` e `frame-ancestors 'none'`.
- **Minimização (LGPD).** O retrato leva nome e valor, mas nunca CPF/CNPJ, endereço, telefone inteiro ou texto
  de conversa; a lista do que falta lançar mostra só data, valor e meio.

## Stack

Next.js 16 (App Router, Server Components) · React 19 · TypeScript · Zod 4 · Tailwind CSS 4 · shadcn/ui ·
Recharts · TanStack Table · Vercel (Blob privado) · Vitest · Node.js (coletor).

## Como rodar

Requisitos: Node.js 20+ e pnpm.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Com `PAINEL_DEMO=1` (o padrão do `.env.example`), <http://localhost:3000> abre direto no retrato de exemplo
(13 meses de lançamentos inventados, gerados por `pnpm exemplo:gerar`).

### Ponta a ponta com o coletor de exemplo

O [`coletor-exemplo/`](coletor-exemplo) faz o papel do coletor de produção a partir de três CSVs fictícios
(extrato do banco, planilha de entradas e de saídas): casa banco × planilha, marca o que é previsto e a
distribuição aos sócios, assina e envia.

```bash
# 1. no .env.local: tire o PAINEL_DEMO e deixe PAINEL_LINK_TOKEN e PAINEL_HMAC_SEGREDO preenchidos
pnpm dev

# 2. em outro terminal, com o MESMO segredo
PAINEL_HMAC_SEGREDO=<o mesmo do .env.local> pnpm coletor:exemplo --enviar http://localhost:3000/api/retrato

# 3. abra http://localhost:3000/p/<PAINEL_LINK_TOKEN>
```

Sem `--enviar`, o coletor só grava o retrato em `coletor-exemplo/saida/retrato.json`. As datas dos CSVs são
empurradas para o mês atual, então a tela sempre tem dados do mês.

### Publicar na Vercel

Ligue um Vercel Blob **privado** ao projeto, defina `PAINEL_LINK_TOKEN` e `PAINEL_HMAC_SEGREDO` nas variáveis de
ambiente e publique. Para trocar o token (link vazou, alguém saiu): `node scripts/trocar-token.mjs`.

## Testes

```bash
pnpm test        # 373 testes (Vitest): contas, conciliação, contrato, rotas, link secreto, HMAC, coletor
pnpm typecheck
pnpm lint
pnpm build
```

Os testes cobrem, entre outros: a assinatura HMAC e a janela do carimbo, a porta única do link secreto, a rota
`POST /api/retrato` (200/401/409/422), a régua banco × planilha (empates, centavos, cartão pelo vencimento), o
lançado × falta lançar (as partes sempre fecham com o total), a distribuição aos sócios fora das despesas e o
coletor de exemplo gerando um retrato que passa na mesma validação da rota.

## Autor

**Carlos Eduardo Brandão Benedito** — [github.com/cadubra2](https://github.com/cadubra2)

## Licença

[MIT](LICENSE). Os componentes em `components/shadcn/` vêm do [shadcn/ui](https://ui.shadcn.com) (MIT).
