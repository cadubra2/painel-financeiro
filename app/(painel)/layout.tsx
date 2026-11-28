import { AtualizadoHa } from "@/components/AtualizadoHa";
import { Navegacao } from "@/components/Navegacao";
import { carregarPainel } from "@/lib/painel/dados";
import { ABAS_SO_DO_COMPLETO, FAIXA_DO_GRUPO, soOGrupo } from "@/lib/visao/modo";

export default async function LayoutDoPainel({ children }: { children: React.ReactNode }) {
  const { visao: v, origem, acesso, recusado } = await carregarPainel();
  const grupo = soOGrupo(v);
  const problemas =
    v.fontes.filter((f) => f.situacao === "parada" || f.situacao === "falhou").length +
    (v.conexao_do_banco?.precisa_reconectar ? 1 : 0) +
    (v.conferencia.grupo?.leitura_ia === "parada" ? 1 : 0) +
    (recusado ? 1 : 0);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-16">
      <header className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
        <h1 className="text-xl font-semibold text-texto">Painel Financeiro</h1>
        <p className="text-sm">
          <AtualizadoHa geradoEm={v.gerado_em} aoVivo={origem === "guardado"} />
        </p>
      </header>
      <p className="mt-1 text-xs text-fraco">
        {grupo
          ? "Só o que foi postado no grupo do Financeiro. Cada linha diz se foi lida do texto ou pela IA, e quanto confiar nela."
          : "Tudo o que as fontes já sabem, sem esperar a conferência. Cada linha diz se a Júlia já conferiu."}
      </p>

      {/* Modo "só o grupo" (contrato 2.3.0): a faixa fica em toda tela. Não há link para o modo completo: a troca é na VPS. */}
      {grupo && (
        <div role="status" className="mt-3 rounded-xl border-2 border-info bg-info-fundo p-3 text-sm text-texto">
          <p className="font-semibold text-info">{FAIXA_DO_GRUPO.titulo}</p>
          <p className="mt-1">{FAIXA_DO_GRUPO.texto}</p>
        </div>
      )}

      {origem === "exemplo" && (
        <p role="status" className="mt-3 rounded-xl bg-exemplo-fundo p-3 text-sm font-semibold text-exemplo-texto">
          {acesso.demonstracao
            ? "DEMONSTRAÇÃO com dados FALSOS. Nenhum número aqui é do escritório."
            : "Ainda não chegou nenhum retrato do coletor. Os números abaixo são de EXEMPLO (falsos)."}
        </p>
      )}

      <div className="mt-4">
        <Navegacao alertas={{ "/saude": problemas }} esconder={grupo ? ABAS_SO_DO_COMPLETO : []} />
      </div>
      <main className="mt-2">{children}</main>
      <footer className="mt-10 text-xs text-fraco">
        Só leitura. O painel não lança nada, não escreve no hub nem na planilha e não manda mensagem a ninguém. Contrato{" "}
        {v.versao}
        {grupo && " · fonte: só o grupo do Financeiro"}.
      </footer>
    </div>
  );
}
