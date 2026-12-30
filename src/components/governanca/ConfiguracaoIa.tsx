"use client";

import { useId, useState, useTransition } from "react";
import { KeyRound, LoaderCircle, PlugZap, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Campo } from "@/components/common/Campo";
import { ConfirmActionButton } from "@/components/common/ConfirmActionButton";
import { HelpTip } from "@/components/common/HelpTip";
import { CLASSE_BOTAO_ICONE, CLASSE_BOTAO_ICONE_PERIGO, IconeAcao } from "@/components/common/IconeAcao";
import { MensagemAcao } from "@/components/common/MensagemAcao";
import { TesteOrcamentoIa } from "@/components/governanca/TesteOrcamentoIa";
import { IconeIa } from "@/components/ia/IconeIa";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";
import { apagarChaveIa, salvarChaveIa, salvarConfiguracaoIa, testarMotorIa } from "@/lib/actions/configuracoes-ia";
import { ESTADO_INICIAL, type EstadoAcao } from "@/lib/erros";
import { enviarSemReset } from "@/lib/formulario-sem-perda";
import {
  FUNCOES_IA,
  MODELOS,
  PROVEDORES,
  ROTULO_PROVEDOR,
  SITE_DA_CHAVE,
  doProvedor,
  type FuncaoIa,
  type Provedor,
} from "@/lib/ia/catalogo";

export type MotorNaTela = {
  provedor: Provedor;
  modelo: string;
  /** 4 últimos caracteres; a chave inteira nunca chega ao navegador. */
  chaveFinal: string | null;
  /** "26/12/2026 08:43 por Antonio" */
  trocadaEm: string | null;
};

export type ConfiguracaoNaTela = {
  ligada: boolean;
  provedor: Provedor;
  cotacao: number;
  motores: MotorNaTela[];
  funcoes: { id: FuncaoIa; ligada: boolean; provedor: Provedor | null }[];
};

const preco = (valor: number) => valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ConfiguracaoIa({ configuracao }: { configuracao: ConfiguracaoNaTela }) {
  const formId = useId();
  const [estado, setEstado] = useState<EstadoAcao>(ESTADO_INICIAL);
  const [salvando, iniciarSalvar] = useTransition();
  const [alterado, setAlterado] = useState(false);
  const [ligada, setLigada] = useState(configuracao.ligada);
  const [provedor, setProvedor] = useState<Provedor>(configuracao.provedor);
  const [modelos, setModelos] = useState<Record<string, string>>(() =>
    Object.fromEntries(configuracao.motores.map((motor) => [motor.provedor, motor.modelo])),
  );
  const [chaveDe, setChaveDe] = useState<Provedor | null>(null);
  const [testandoOrcamento, setTestandoOrcamento] = useState(false);
  const [teste, setTeste] = useState<EstadoAcao | null>(null);
  const [testando, setTestando] = useState<Provedor | null>(null);
  const [, iniciar] = useTransition();

  function salvar(dados: FormData) {
    iniciarSalvar(async () => {
      const resposta = await salvarConfiguracaoIa(ESTADO_INICIAL, dados);
      setEstado(resposta);
      if (resposta.ok) setAlterado(false);
    });
  }

  const motor = (id: Provedor) => configuracao.motores.find((item) => item.provedor === id);
  const semChave = ligada && !motor(provedor)?.chaveFinal;

  function testar(id: Provedor) {
    setTeste(null);
    setTestando(id);
    iniciar(async () => {
      const resposta = await testarMotorIa(id, modelos[id]);
      setTeste(resposta);
      setTestando(null);
    });
  }

  async function apagar(dados: FormData) {
    const resposta = await apagarChaveIa(dados);
    setTeste(null);
    if (resposta.ok) toast.success(resposta.message);
    else toast.error(resposta.message);
  }

  return (
    <section aria-labelledby={`${formId}-titulo`} className="rounded-lg border border-border bg-card p-4 shadow-sm">
      {/* os diálogos da chave têm formulário próprio; por isso os campos se ligam a este pelo id */}
      <form id={formId} onSubmit={enviarSemReset(salvar)} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <IconeIa className="size-4 shrink-0" />
          <h2 id={`${formId}-titulo`} className="text-sm font-semibold">
            Inteligência artificial
          </h2>
          <HelpTip title="Inteligência artificial">
            <p>
              Cada motor guarda a sua chave. Para trocar, escolha outro em <b>Motor</b> e salve. Cada função também pode
              ter um motor só dela.
            </p>
            <p>
              A IA preenche o formulário; a pessoa confere e salva. Quem pode usar é definido em Privilégios, em
              “Usar inteligência artificial”.
            </p>
            <p>O DeepSeek guarda o que recebe em servidores na China.</p>
          </HelpTip>
        </div>
        <div className="flex items-center gap-3">
          {alterado && <span className="text-xs font-medium text-warning-strong">Alterações não salvas</span>}
          <Button type="submit" form={formId} disabled={salvando} aria-busy={salvando || undefined}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </div>

      <div
        onChange={() => {
          setAlterado(true);
          setEstado(ESTADO_INICIAL);
        }}
      >
        <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-3">
          <label className="flex h-9 items-center gap-2 text-sm font-medium">
            <Checkbox
              form={formId}
              name="ligada"
              value="1"
              checked={ligada}
              onChange={(evento) => setLigada(evento.target.checked)}
            />
            Ligada
          </label>
          <Campo rotulo="Motor" htmlFor={`${formId}-motor`} className="w-44">
            <Select
              id={`${formId}-motor`}
              form={formId}
              name="provedor"
              value={provedor}
              onChange={(evento) => setProvedor(evento.target.value as Provedor)}
            >
              {PROVEDORES.map((id) => (
                <option key={id} value={id}>
                  {ROTULO_PROVEDOR[id]}
                </option>
              ))}
            </Select>
          </Campo>
          <div className="w-32">
            <div className="flex items-center gap-1">
              <Label htmlFor={`${formId}-cotacao`}>Dólar (R$)</Label>
              <HelpTip title="Dólar">
                <p>Os provedores cobram em dólar. Este valor converte o gasto estimado para reais nas próximas consultas.</p>
              </HelpTip>
            </div>
            <Input
              id={`${formId}-cotacao`}
              form={formId}
              name="cotacao"
              inputMode="decimal"
              required
              defaultValue={configuracao.cotacao.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
              className="mt-1"
            />
          </div>
          {semChave && (
            <p className="pb-2 text-sm font-medium text-warning-strong">Falta a chave {doProvedor(provedor)}.</p>
          )}
        </div>
        <MensagemAcao estado={estado} className="mt-2" />

        <div className="mt-4 flex flex-wrap items-start gap-4">
          <div className="max-w-full">
            <div className="overflow-x-auto rounded-md border border-border">
              <Table cartaoNoCelular densidade="compacta">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Motor</TableHead>
                    <TableHead scope="col">
                      <span className="inline-flex items-center gap-1">
                        Modelo
                        <HelpTip title="Modelo e preço">
                          <p>
                            Ao lado do nome, o preço em dólar por milhão de tokens: entrada / saída. Um token é um pedaço de
                            palavra.
                          </p>
                          <p>O DeepSeek cobra o dobro das 22h à 1h e das 3h às 7h, de domingo à noite a sexta de manhã.</p>
                        </HelpTip>
                      </span>
                    </TableHead>
                    <TableHead scope="col">Chave de API</TableHead>
                    <TableHead scope="col" className="w-28 text-right">
                      Ações
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {configuracao.motores.map((item) => {
                    const nome = ROTULO_PROVEDOR[item.provedor];
                    return (
                      <TableRow key={item.provedor}>
                        <TableRowHead className="font-medium">{nome}</TableRowHead>
                        <TableCell data-label="Modelo">
                          <Select
                            form={formId}
                            name={`modelo:${item.provedor}`}
                            aria-label={`Modelo ${doProvedor(item.provedor)}`}
                            value={modelos[item.provedor]}
                            onChange={(evento) => setModelos((atual) => ({ ...atual, [item.provedor]: evento.target.value }))}
                            className="h-8 w-60 max-w-full sm:w-72"
                          >
                            {MODELOS[item.provedor].map((modelo) => (
                              <option key={modelo.id} value={modelo.id}>
                                {modelo.rotulo} · {preco(modelo.tarifa.entrada)} / {preco(modelo.tarifa.saida)}
                                {modelo.soTexto ? " · só texto" : ""}
                              </option>
                            ))}
                          </Select>
                        </TableCell>
                        <TableCell data-label="Chave de API" className="whitespace-nowrap">
                          {item.chaveFinal ? (
                            <span title={item.trocadaEm ? `Guardada em ${item.trocadaEm}` : undefined}>
                              <span aria-hidden="true">•••• </span>
                              <span className="sr-only">termina em </span>
                              <span className="font-mono">{item.chaveFinal}</span>
                            </span>
                          ) : (
                            <span className="text-muted-foreground">Sem chave</span>
                          )}
                        </TableCell>
                        <TableCell data-label="Ações">
                          <div className="flex justify-end gap-0.5">
                            <button
                              type="button"
                              className={CLASSE_BOTAO_ICONE}
                              disabled={!item.chaveFinal || testando !== null}
                              aria-busy={testando === item.provedor || undefined}
                              onClick={() => testar(item.provedor)}
                            >
                              {testando === item.provedor ? (
                                <>
                                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                                  <span className="sr-only">Testando {nome}</span>
                                </>
                              ) : (
                                <IconeAcao icone={PlugZap} rotulo={`Testar ${nome}`} />
                              )}
                            </button>
                            <button type="button" className={CLASSE_BOTAO_ICONE} onClick={() => setChaveDe(item.provedor)}>
                              <IconeAcao
                                icone={KeyRound}
                                rotulo={`${item.chaveFinal ? "Trocar chave" : "Colar chave"} ${doProvedor(item.provedor)}`}
                              />
                            </button>
                            <ConfirmActionButton
                              action={apagar}
                              fields={{ provedor: item.provedor }}
                              trigger={<IconeAcao icone={Trash2} rotulo={`Apagar chave ${doProvedor(item.provedor)}`} />}
                              triggerClassName={CLASSE_BOTAO_ICONE_PERIGO}
                              disabled={!item.chaveFinal}
                              titulo={`Apagar a chave ${doProvedor(item.provedor)}?`}
                              mensagem="Ela sai do cofre e não pode ser recuperada. As funções que usam este motor param até você colar outra chave."
                              confirmLabel="Apagar"
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <MensagemAcao estado={teste} className="mt-2" />
          </div>

          <div className="grid max-w-full justify-items-start gap-2">
            <div className="max-w-full overflow-x-auto rounded-md border border-border">
              <Table cartaoNoCelular densidade="compacta">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Função</TableHead>
                    <TableHead scope="col" className="w-16 text-center">
                      Ligada
                    </TableHead>
                    <TableHead scope="col" className="w-48">
                      Motor
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {FUNCOES_IA.map((funcao) => {
                    const atual = configuracao.funcoes.find((item) => item.id === funcao.id);
                    return (
                      <TableRow key={funcao.id}>
                        <TableRowHead>{funcao.rotulo}</TableRowHead>
                        <TableCell data-label="Ligada" className="text-center">
                          <Checkbox
                            form={formId}
                            name={`funcao:${funcao.id}`}
                            value="1"
                            aria-label={`${funcao.rotulo}: ligada`}
                            defaultChecked={atual?.ligada ?? false}
                          />
                        </TableCell>
                        <TableCell data-label="Motor">
                          <Select
                            form={formId}
                            name={`motor:${funcao.id}`}
                            aria-label={`${funcao.rotulo}: motor`}
                            defaultValue={atual?.provedor ?? ""}
                            className="h-8 w-44"
                          >
                            <option value="">O mesmo de cima</option>
                            {PROVEDORES.map((id) => (
                              <option key={id} value={id}>
                                {ROTULO_PROVEDOR[id]}
                              </option>
                            ))}
                          </Select>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setTestandoOrcamento(true)}>
              <IconeIa />
              Testar com um orçamento
            </Button>
          </div>
        </div>
      </div>

      {testandoOrcamento && <TesteOrcamentoIa aoFechar={() => setTestandoOrcamento(false)} />}

      {chaveDe && (
        <ChaveDialog
          key={chaveDe}
          provedor={chaveDe}
          trocar={Boolean(motor(chaveDe)?.chaveFinal)}
          aoGuardar={() => {
            setEstado(ESTADO_INICIAL);
            setTeste(null);
          }}
          aoFechar={() => setChaveDe(null)}
        />
      )}
    </section>
  );
}

function ChaveDialog({
  provedor,
  trocar,
  aoGuardar,
  aoFechar,
}: {
  provedor: Provedor;
  trocar: boolean;
  aoGuardar: () => void;
  aoFechar: () => void;
}) {
  const id = useId();
  const [estado, setEstado] = useState<EstadoAcao>(ESTADO_INICIAL);
  const [salvando, iniciar] = useTransition();

  function guardar(dados: FormData) {
    iniciar(async () => {
      const resposta = await salvarChaveIa(ESTADO_INICIAL, dados);
      if (resposta.ok) {
        toast.success(resposta.message);
        aoGuardar();
        aoFechar();
      } else {
        setEstado(resposta);
      }
    });
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && aoFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {trocar ? "Trocar chave" : "Colar chave"} {doProvedor(provedor)}
          </DialogTitle>
          <DialogDescription>
            Crie a chave no{" "}
            <a
              href={SITE_DA_CHAVE[provedor]}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline underline-offset-4"
            >
              site {doProvedor(provedor)}
            </a>
            . Depois de guardada, ninguém mais a vê: a tela mostra só os 4 últimos caracteres.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={enviarSemReset(guardar)} className="grid gap-4">
          <input type="hidden" name="provedor" value={provedor} />
          <Campo rotulo="Chave de API" htmlFor={`${id}-chave`} obrigatorio>
            <Input
              id={`${id}-chave`}
              name="chave"
              type="password"
              autoComplete="off"
              spellCheck={false}
              required
              aria-label={`Chave de API ${doProvedor(provedor)}`}
            />
          </Campo>
          <MensagemAcao estado={estado} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={aoFechar}>
              Voltar
            </Button>
            <Button type="submit" disabled={salvando} aria-busy={salvando || undefined}>
              {salvando ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
