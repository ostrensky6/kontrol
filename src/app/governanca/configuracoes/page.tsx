import { Suspense } from "react";

import { PageHeader } from "@/components/app/PageHeader";
import { AvisoLeitura } from "@/components/common/AvisoLeitura";
import { HelpTip } from "@/components/common/HelpTip";
import { ConfiguracaoIa, type ConfiguracaoNaTela } from "@/components/governanca/ConfiguracaoIa";
import { IconeIa } from "@/components/ia/IconeIa";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";
import { temPapel } from "@/lib/auth/roles";
import { formatDateTime, formatInteger } from "@/lib/formatters";
import { FUNCOES_IA, PROVEDORES, ROTULO_PROVEDOR, ehProvedor, rotuloDaFuncao } from "@/lib/ia/catalogo";
import { FalhaIa, saldoDeepSeek } from "@/lib/ia/provedores";
import { lerChave } from "@/lib/ia/servidor";
import { formatarGasto, mesesDeUso, periodoDoMes, resumirUso, type GrupoUso, type LinhaUso } from "@/lib/ia/uso";
import { novaLeitura } from "@/lib/supabase/leitura";
import { lerTudo } from "@/lib/supabase/ler-tudo";
import { createClientUntyped } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
// O botão Testar espera até 25 s por tentativa; o teste com um orçamento, até 50 s.
export const maxDuration = 60;

type LinhaMotor = {
  provedor: string;
  modelo: string;
  chave_final: string | null;
  chave_trocada_em: string | null;
  chave_trocada_por: string | null;
};
type LinhaFuncao = { funcao: string; ligada: boolean; provedor: string | null };
type Pessoa = { id: string; nome: string | null; email: string | null };

export default async function ConfiguracoesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await temPapel("admin"))) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-6 text-center font-sans sm:px-6 sm:py-8">
        <p className="text-muted-foreground">Acesso restrito ao administrador.</p>
      </main>
    );
  }

  const { mes: mesPedido } = await searchParams;
  const { mes, de, ate } = periodoDoMes(typeof mesPedido === "string" ? mesPedido : undefined);
  const leitura = novaLeitura("/governanca/configuracoes");
  const supabase = await createClientUntyped();
  const [config, motores, funcoes, uso, perfis] = await Promise.all([
    leitura.de("configuração", supabase.from("ia_configuracao").select("ligada, provedor, cotacao_dolar").eq("id", 1).single()),
    leitura.de("motores", supabase.from("ia_provedores").select("provedor, modelo, chave_final, chave_trocada_em, chave_trocada_por")),
    leitura.de("funções", supabase.from("ia_funcoes").select("funcao, ligada, provedor")),
    leitura.de(
      "uso e gasto",
      lerTudo<LinhaUso>((inicio, fim) =>
        supabase
          .from("ia_uso")
          .select("usuario_id, funcao, provedor, ok, custo_brl")
          .gte("ocorrido_em", de)
          .lt("ocorrido_em", ate)
          .order("id")
          .range(inicio, fim),
      ),
    ),
    leitura.de("pessoas", supabase.from("perfis").select("id, nome, email")),
  ]);

  const nomes = new Map(((perfis.data ?? []) as Pessoa[]).map((p) => [p.id, p.nome || p.email || "Sem nome"]));
  const nomeDe = (id: string) => (id ? (nomes.get(id) ?? "Pessoa removida") : "Sem identificação");
  const linhasMotor = (motores.data ?? []) as LinhaMotor[];
  const linhasFuncao = (funcoes.data ?? []) as LinhaFuncao[];
  const configuracao: ConfiguracaoNaTela | null =
    config.data && ehProvedor(config.data.provedor) && linhasMotor.length > 0
      ? {
          ligada: config.data.ligada === true,
          provedor: config.data.provedor,
          cotacao: Number(config.data.cotacao_dolar),
          motores: PROVEDORES.flatMap((provedor) => {
            const linha = linhasMotor.find((item) => item.provedor === provedor);
            if (!linha) return [];
            const quem = linha.chave_trocada_por ? ` por ${nomeDe(linha.chave_trocada_por)}` : "";
            return [
              {
                provedor,
                modelo: linha.modelo,
                chaveFinal: linha.chave_final,
                trocadaEm: linha.chave_trocada_em ? `${formatDateTime(linha.chave_trocada_em)}${quem}` : null,
              },
            ];
          }),
          funcoes: FUNCOES_IA.map((funcao) => {
            const linha = linhasFuncao.find((item) => item.funcao === funcao.id);
            return { id: funcao.id, ligada: linha?.ligada === true, provedor: ehProvedor(linha?.provedor) ? linha.provedor : null };
          }),
        }
      : null;
  const resumo = resumirUso(uso.data);
  const temChaveDeepSeek = configuracao?.motores.some((motor) => motor.provedor === "deepseek" && motor.chaveFinal);

  return (
    <main className="app-page-container space-y-5">
      <AvisoLeitura falhas={leitura.falhas} />
      <PageHeader
        title="Configurações"
        help={
          <HelpTip title="Configurações">
            <p>Ajustes que valem para o Kontrol inteiro. Só o administrador vê e muda.</p>
          </HelpTip>
        }
      />

      {configuracao && <ConfiguracaoIa configuracao={configuracao} />}

      <section aria-labelledby="uso-ia" className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <IconeIa className="size-4 shrink-0" />
            <h2 id="uso-ia" className="text-sm font-semibold">
              Uso e gasto
            </h2>
            <HelpTip title="Uso e gasto">
              <p>
                Cada consulta à IA conta aqui, inclusive as que falharam e os testes de chave. O gasto é estimado pelo preço
                do modelo e pelo dólar informado acima; vale a fatura do provedor.
              </p>
              <p>O Kontrol não guarda o conteúdo enviado nem a resposta. A exceção é a leitura dos documentos do pedido, que fica no próprio pedido para a comparação.</p>
            </HelpTip>
          </div>
          <form action="/governanca/configuracoes" method="get" className="flex items-center gap-2">
            <Select name="mes" aria-label="Mês" defaultValue={mes.valor} key={mes.valor} className="w-48">
              {mesesDeUso().map((item) => (
                <option key={item.valor} value={item.valor}>
                  {item.rotulo}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline">
              Ver
            </Button>
          </form>
        </div>

        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <span>
            <b className="font-semibold">{formatInteger(resumo.consultas)}</b> {resumo.consultas === 1 ? "consulta" : "consultas"}
          </span>
          <span>
            <b className="font-semibold">{formatarGasto(resumo.reais)}</b> no mês
          </span>
          {resumo.falhas > 0 && (
            <span>
              <b className="font-semibold">{formatInteger(resumo.falhas)}</b> {resumo.falhas === 1 ? "falhou" : "falharam"}
            </span>
          )}
          {temChaveDeepSeek && (
            <Suspense fallback={<span className="text-muted-foreground">Saldo no DeepSeek: consultando…</span>}>
              <SaldoDeepSeek />
            </Suspense>
          )}
        </p>

        {resumo.consultas > 0 && (
          <div className="mt-4 grid items-start gap-4 lg:grid-cols-3">
            <TabelaUso titulo="Função" grupos={resumo.porFuncao} rotulo={rotuloDaFuncao} />
            <TabelaUso
              titulo="Motor"
              grupos={resumo.porMotor}
              rotulo={(chave) => (ehProvedor(chave) ? ROTULO_PROVEDOR[chave] : chave)}
            />
            <TabelaUso titulo="Pessoa" grupos={resumo.porPessoa} rotulo={nomeDe} />
          </div>
        )}
      </section>
    </main>
  );
}

function TabelaUso({ titulo, grupos, rotulo }: { titulo: string; grupos: GrupoUso[]; rotulo: (chave: string) => string }) {
  return (
    <div className="overflow-x-auto rounded-md border border-border">
      <Table densidade="compacta">
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{titulo}</TableHead>
            <TableHead scope="col" className="w-24 text-right">
              Consultas
            </TableHead>
            <TableHead scope="col" className="w-28 text-right">
              Gasto
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {grupos.map((grupo) => (
            <TableRow key={grupo.chave}>
              <TableRowHead>{rotulo(grupo.chave)}</TableRowHead>
              <TableCell className="text-right tabular-nums">{formatInteger(grupo.consultas)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatarGasto(grupo.reais)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Consulta o DeepSeek na hora; se ele demorar ou falhar, o resto da tela não espera. */
async function SaldoDeepSeek() {
  const texto = await lerSaldo();
  return <span>Saldo no DeepSeek: {texto}</span>;
}

async function lerSaldo(): Promise<string> {
  try {
    const chave = await lerChave("deepseek");
    if (!chave) return "sem chave";
    const saldo = await saldoDeepSeek(chave);
    const valores = saldo.valores.map(({ moeda, total }) => total.toLocaleString("pt-BR", { style: "currency", currency: moeda }));
    return `${valores.join(" + ") || "não informado"}${saldo.disponivel ? "" : " (insuficiente para novas consultas)"}`;
  } catch (erro) {
    return erro instanceof FalhaIa && erro.motivo === "chave" ? "a chave não foi aceita" : "não foi possível consultar agora";
  }
}
