"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  aprovarAnaliseAdministrativa,
  aprovarCompraFinal,
  cancelarPedidoInterno,
  concluirCompra,
  confirmarEntregaPedidoInterno,
  decidirAprovacaoPedido,
  decidirCoordenacaoLaboratorio,
  devolverParaCompras,
  devolverParaSolicitante,
  encaminharInstituicao,
  enviarCotacao,
  enviarParaValidacao,
  enviarAprovacaoFinal,
  fecharComFornecedor,
  formalizarPedidoInterno,
  marcarAguardandoPagamentoNf,
  marcarOrcamentosRecebidos,
  registrarExcecaoPagamento,
  reprovarPedidoInterno,
  registrarLevantamentoOrcamentos,
  validarInformacoes,
} from "@/lib/actions/pedidos-internos";
import type { FormState } from "@/lib/actions/cadastros";
import { SubmitButton } from "@/components/common/SubmitButton";
import { formularioSemPerda } from "@/lib/formulario-sem-perda";
import { emAprovacaoFluxoNovo, naCotacaoFluxoNovo } from "@/lib/pedido/status";

type Action = (prev: FormState, fd: FormData) => Promise<FormState>;

function Botao({
  pedidoId,
  action,
  label,
  variant = "primary",
  observacao,
  comentarioPlaceholder,
  disabled = false,
  disabledReason,
  children,
}: {
  pedidoId: number;
  action: Action;
  label: string;
  /** aviso (amarelo) = devolver para corrigir; danger (vermelho) = reprovar ou cancelar */
  variant?: "primary" | "outline" | "aviso" | "danger";
  observacao?: string;
  comentarioPlaceholder?: string;
  disabled?: boolean;
  disabledReason?: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState<FormState, FormData>(action, { ok: false });
  // rodada 12: o campo do motivo só aparece depois do clique em Devolver ou
  // Reprovar; antes, a tela mostra só os botões das decisões
  // aberto a partir de um resultado: depois de um envio certo o campo fecha sozinho;
  // depois de um erro continua aberto, com a mensagem, para corrigir
  const [abertoEm, setAbertoEm] = useState<FormState | null>(null);
  const aberto = abertoEm !== null && (abertoEm === state || !state.ok);
  useEffect(() => {
    if (state.ok) router.refresh();
  }, [state, router]);

  const cls =
    variant === "danger"
      ? "h-9 rounded-md border border-danger-strong/30 bg-card px-3 text-sm font-medium text-danger-strong shadow-none hover:bg-danger-soft hover:text-danger-strong disabled:opacity-50"
      : variant === "aviso"
        ? "h-9 rounded-md border border-amber-500/60 bg-card px-3 text-sm font-medium text-warning-strong shadow-none hover:bg-warning-soft hover:text-warning-strong disabled:opacity-50"
        : variant === "outline"
        ? "h-9 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground shadow-none hover:bg-muted hover:text-foreground disabled:opacity-50"
        : "h-9 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-500 disabled:opacity-50";

  if (comentarioPlaceholder && !aberto) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          className={`inline-flex items-center justify-center ${cls}`}
          disabled={disabled}
          title={disabledReason}
          aria-expanded={false}
          onClick={() => setAbertoEm(state)}
        >
          {label}
        </button>
        {disabled && disabledReason && <p className="max-w-80 text-xs text-muted-foreground">{disabledReason}</p>}
        {state.message && (
          <p className={`max-w-80 text-xs ${state.ok ? "text-brand-700 dark:text-brand-300" : "text-danger-strong"}`}>
            {state.message}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className={comentarioPlaceholder ? "flex basis-full flex-col gap-1" : "flex flex-col gap-1"}>
      <form
        action={formAction}
        {...formularioSemPerda(state)}
        className={
          comentarioPlaceholder
            ? "flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 p-2"
            : "flex flex-wrap items-center gap-2"
        }
      >
        <input type="hidden" name="pedido_interno_id" value={pedidoId} />
        {observacao && <input type="hidden" name="observacao" value={observacao} />}
        {comentarioPlaceholder && (
          <input
            name="observacao"
            required
            autoFocus
            aria-label={comentarioPlaceholder}
            placeholder={comentarioPlaceholder}
            className="h-9 min-w-0 flex-1 rounded-md border border-input bg-card px-2 text-sm sm:max-w-80"
          />
        )}
        {children}
        {/* a variante evita que o fundo do botão principal vaze para os botões de contorno */}
        <SubmitButton
          variant={variant === "primary" ? "default" : "outline"}
          disabled={disabled}
          pendingLabel="Enviando…"
          className={cls}
          title={disabledReason}
        >
          {label}
        </SubmitButton>
        {comentarioPlaceholder && (
          <button
            type="button"
            onClick={() => setAbertoEm(null)}
            className="h-9 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Voltar
          </button>
        )}
      </form>
      {disabled && disabledReason && <p className="max-w-80 text-xs text-muted-foreground">{disabledReason}</p>}
      {state.message && (
        <p className={`max-w-80 text-xs ${state.ok ? "text-brand-700 dark:text-brand-300" : "text-danger-strong"}`}>
          {state.message}
        </p>
      )}
    </div>
  );
}

export function PedidoInternoAcoes({
  pedidoId,
  status,
  podeGerir,
  podeCancelar = false,
  temCompraFormal = false,
  podeEnviarValidacao = true,
  motivoSemEnvio,
  motivoSemValidacao,
  aguardandoLaboratorio = false,
  podeDecidirLaboratorio = false,
  pendenciaPagamento = null,
  podeConfirmarEntrega = false,
  motivoSemCotacoesRecebidas = null,
  motivoSemAprovacaoFinal = null,
  motivoProprioPedido = null,
  controlado = false,
  motivoCicloTravado = null,
  motivoItensSemCadastro = null,
  semDocumentoFiscal = false,
  podeDecidirVez = false,
  podeCotar = false,
  motivoCotacao = null,
  motivoSemDecisaoVez = null,
  fontes = [],
  fonteAtual = null,
  rubricaAtual = null,
}: {
  pedidoId: number;
  status: string;
  /** permissão "Aprovar pedidos internos" */
  podeGerir: boolean;
  /** mesma chave do servidor: "Cancelar compras" (compras.cancelar) */
  podeCancelar?: boolean;
  /** pedido devolvido depois de formalizado: retoma a compra que já existe */
  temCompraFormal?: boolean;
  podeEnviarValidacao?: boolean;
  /** 0169: o envio trava sem quem valide (texto do banco) */
  motivoSemEnvio?: string;
  /** 0169: o usuário tem a permissão, mas não é quem valida este pedido */
  motivoSemValidacao?: string;
  /** 0169: material de consumo de laboratório ainda sem a coordenação do laboratório */
  aguardandoLaboratorio?: boolean;
  podeDecidirLaboratorio?: boolean;
  /** 0170 (D6): o que falta para o pedido seguir ao pagamento; null quando pode */
  pendenciaPagamento?: string | null;
  /** 0170: serviço prestado ou entrega a confirmar (quem recebe ou aprova) */
  podeConfirmarEntrega?: boolean;
  /** 0171 (D2): o que falta nos 3 orçamentos; null quando pode seguir */
  motivoSemCotacoesRecebidas?: string | null;
  motivoSemAprovacaoFinal?: string | null;
  /** 0136 (D2): quem pediu não dá a aprovação final do próprio pedido; null quando pode */
  motivoProprioPedido?: string | null;
  /** 0174 (D9): pedido com produto controlado: só pela FUNPAR, sem compra direta */
  controlado?: boolean;
  /** 0176: pedido do ciclo seguinte; o texto diz quando a formalização abre */
  motivoCicloTravado?: string | null;
  /** item novo (nunca comprado) ainda sem insumo: o banco recusa a formalização */
  motivoItensSemCadastro?: string | null;
  /** bug 1 de 27/11/2026: "Concluir compra" espera a nota fiscal (ou boleto/comprovante) */
  semDocumentoFiscal?: boolean;
  /** 0188 (ordem nova): o usuário decide a aprovação em que o pedido está */
  podeDecidirVez?: boolean;
  /** 0190: quem pediu (ou o substituto) envia a cotação ao financeiro */
  podeCotar?: boolean;
  /** 0189/0190: o que falta na cotação (3 orçamentos com documento; na conferência, um escolhido); null quando completa */
  motivoCotacao?: string | null;
  /** 0188: tem "Aprovar pedidos", mas a vez é de outra pessoa (o texto diz de quem) */
  motivoSemDecisaoVez?: string | null;
  /** 0188: fontes de pagamento cadastradas (o financeiro escolhe uma ao aprovar) */
  fontes?: { nome: string; descricao?: string | null }[];
  fonteAtual?: string | null;
  rubricaAtual?: string | null;
}) {
  if (status === "cancelado" || status === "compra_concluida") {
    return null;
  }

  return (
    <div className="flex flex-wrap items-start gap-2">
      {["rascunho", "ajuste_solicitante", "ajuste_compras"].includes(status) && (
        <Botao
          pedidoId={pedidoId}
          action={enviarParaValidacao}
          label={status === "rascunho" ? "Enviar para aprovação" : "Reenviar"}
          disabled={!podeEnviarValidacao || Boolean(motivoSemEnvio)}
          disabledReason={
            motivoSemEnvio ??
            "Complete tipo de material, objetivo, justificativa e ao menos um item antes de enviar."
          }
        />
      )}

      {/* 0190: ordem nova — laboratório ou campo, financeiro, coordenador do projeto; depois da cotação, a conferência do financeiro */}
      {emAprovacaoFluxoNovo(status) && podeDecidirVez && (
        <>
          {status === "aguardando_financeiro" ? (
            <Botao
              pedidoId={pedidoId}
              action={decidirAprovacaoPedido}
              label="Aprovar com esta fonte"
              // o item novo vem antes: é o que a pessoa já pode resolver (Cadastrar insumo)
              disabled={Boolean(motivoItensSemCadastro) || Boolean(motivoProprioPedido)}
              disabledReason={motivoItensSemCadastro ?? motivoProprioPedido ?? undefined}
            >
              <input type="hidden" name="decisao" value="aprovado" />
              <div className="grid w-72 gap-2">
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Fonte de pagamento
                  <select
                    name="fonte_recurso"
                    required
                    defaultValue={fontes.some((f) => f.nome === fonteAtual) ? fonteAtual ?? "" : ""}
                    className="h-9 rounded-md border border-input bg-card px-2 text-sm text-foreground"
                  >
                    <option value="">Escolha a fonte…</option>
                    {fontes.map((f) => (
                      <option key={f.nome} value={f.nome}>
                        {f.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                  Rubrica (opcional)
                  <input
                    name="rubrica"
                    defaultValue={rubricaAtual ?? undefined}
                    className="h-9 rounded-md border border-input bg-card px-2 text-sm text-foreground"
                  />
                </label>
              </div>
            </Botao>
          ) : status === "aguardando_conferencia" ? (
            // 0190: o financeiro confere a cotação; a compra nasce aqui
            <Botao
              pedidoId={pedidoId}
              action={decidirAprovacaoPedido}
              label="Liberar a compra"
              disabled={Boolean(motivoCotacao) || Boolean(motivoProprioPedido)}
              disabledReason={motivoCotacao ?? motivoProprioPedido ?? undefined}
            >
              <input type="hidden" name="decisao" value="aprovado" />
            </Botao>
          ) : (
            <Botao
              pedidoId={pedidoId}
              action={decidirAprovacaoPedido}
              label={status === "aguardando_area" ? "Aprovar pelo laboratório ou campo" : "Aprovar pedido"}
              disabled={Boolean(motivoProprioPedido)}
              disabledReason={motivoProprioPedido ?? undefined}
            >
              <input type="hidden" name="decisao" value="aprovado" />
            </Botao>
          )}
          <Botao
            pedidoId={pedidoId}
            action={decidirAprovacaoPedido}
            // 0190: na conferência, devolve só a cotação; as três aprovações ficam
            label={status === "aguardando_conferencia" ? "Devolver a cotação" : "Devolver ao solicitante"}
            variant="aviso"
            comentarioPlaceholder={
              status === "aguardando_conferencia" ? "O que corrigir na cotação (obrigatório)" : "O que corrigir (obrigatório)"
            }
          >
            <input type="hidden" name="decisao" value="devolvido" />
          </Botao>
          <Botao
            pedidoId={pedidoId}
            action={reprovarPedidoInterno}
            label="Reprovar"
            variant="danger"
            comentarioPlaceholder="Motivo da reprovação"
          />
        </>
      )}
      {emAprovacaoFluxoNovo(status) && !podeDecidirVez && motivoSemDecisaoVez && (
        <p className="max-w-80 text-xs text-muted-foreground">{motivoSemDecisaoVez}</p>
      )}

      {/* 0190: a cotação, depois das três aprovações; vai para a conferência do financeiro */}
      {naCotacaoFluxoNovo(status) && podeCotar && (
        <Botao
          pedidoId={pedidoId}
          action={enviarCotacao}
          label="Enviar cotação ao financeiro"
          disabled={Boolean(motivoCotacao)}
          disabledReason={motivoCotacao ?? undefined}
        />
      )}

      {status === "em_validacao" && podeGerir && (
        <>
          <Botao
            pedidoId={pedidoId}
            action={validarInformacoes}
            label="Aprovar pedido"
            disabled={Boolean(motivoSemValidacao)}
            disabledReason={motivoSemValidacao}
          />
          <Botao
            pedidoId={pedidoId}
            action={devolverParaSolicitante}
            label="Devolver ao solicitante"
            variant="aviso"
            comentarioPlaceholder="Motivo obrigatório"
          />
          {/* 0186: reprovar encerra o pedido; devolver deixa corrigir */}
          {!motivoSemValidacao && (
            <Botao
              pedidoId={pedidoId}
              action={reprovarPedidoInterno}
              label="Reprovar"
              variant="danger"
              comentarioPlaceholder="Motivo da reprovação"
            />
          )}
        </>
      )}

      {status === "validado" && aguardandoLaboratorio && podeDecidirLaboratorio && (
        <>
          <Botao pedidoId={pedidoId} action={decidirCoordenacaoLaboratorio} label="Aprovar pelo laboratório">
            <input type="hidden" name="decisao" value="aprovado" />
          </Botao>
          <Botao
            pedidoId={pedidoId}
            action={decidirCoordenacaoLaboratorio}
            label="Devolver ao solicitante"
            variant="aviso"
            comentarioPlaceholder="Motivo obrigatório"
          >
            <input type="hidden" name="decisao" value="devolvido" />
          </Botao>
          <Botao
            pedidoId={pedidoId}
            action={reprovarPedidoInterno}
            label="Reprovar"
            variant="danger"
            comentarioPlaceholder="Motivo da reprovação"
          />
        </>
      )}

      {status === "validado" && podeGerir && (
        <Botao
          pedidoId={pedidoId}
          action={formalizarPedidoInterno}
          label={temCompraFormal ? "Retomar a compra" : "Formalizar em compras"}
          disabled={aguardandoLaboratorio || Boolean(motivoItensSemCadastro) || Boolean(motivoCicloTravado)}
          disabledReason={
            aguardandoLaboratorio
              ? "Material de consumo de laboratório só segue para compras depois da aprovação da coordenação do laboratório."
              : // o item novo vem antes do ciclo: é o que a pessoa já pode resolver
                (motivoItensSemCadastro ?? motivoCicloTravado ?? undefined)
          }
        />
      )}

      {status === "analise_administrativa" && podeGerir && (
        <>
          <Botao pedidoId={pedidoId} action={aprovarAnaliseAdministrativa} label="Autorizar compra" />
          <Botao
            pedidoId={pedidoId}
            action={devolverParaCompras}
            label="Devolver para ajuste"
            variant="aviso"
            comentarioPlaceholder="Motivo obrigatório"
          />
        </>
      )}

      {/* 0186: o administrativo também reprova (encerra) antes de autorizar */}
      {["formalizado", "analise_administrativa"].includes(status) && podeGerir && (
        <Botao
          pedidoId={pedidoId}
          action={reprovarPedidoInterno}
          label="Reprovar"
          variant="danger"
          comentarioPlaceholder="Motivo da reprovação"
        />
      )}

      {status === "aprovado_compra" && podeGerir && (
        <Botao pedidoId={pedidoId} action={registrarLevantamentoOrcamentos} label="Registrar cotações" />
      )}

      {status === "orcamentos" && podeGerir && (
        <>
          <Botao
            pedidoId={pedidoId}
            action={marcarOrcamentosRecebidos}
            label="Marcar cotações recebidas"
            disabled={Boolean(motivoSemCotacoesRecebidas)}
            disabledReason={motivoSemCotacoesRecebidas ?? undefined}
          />
        </>
      )}

      {status === "orcamentos_recebidos" && podeGerir && (
        <Botao
          pedidoId={pedidoId}
          action={enviarAprovacaoFinal}
          label="Enviar para aprovação final"
          disabled={Boolean(motivoSemAprovacaoFinal)}
          disabledReason={motivoSemAprovacaoFinal ?? undefined}
        />
      )}

      {status === "aguardando_aprovacao_final" && podeGerir && (
        <Botao
          pedidoId={pedidoId}
          action={aprovarCompraFinal}
          label="Aprovar compra final"
          disabled={Boolean(motivoProprioPedido)}
          disabledReason={motivoProprioPedido ?? undefined}
        />
      )}

      {status === "aprovado_para_compra" && podeGerir && (
        <>
          <Botao
            pedidoId={pedidoId}
            action={fecharComFornecedor}
            label="Fechar com fornecedor"
            // 0188: na ordem nova o ciclo do dia 10 trava aqui (antes, na formalização)
            disabled={controlado || Boolean(motivoCicloTravado)}
            disabledReason={
              controlado ? "Produto controlado: não pode ser compra direta. Encaminhe à FUNPAR." : (motivoCicloTravado ?? undefined)
            }
          />
          <Botao
            pedidoId={pedidoId}
            action={encaminharInstituicao}
            label="Encaminhar à instituição"
            variant="outline"
            disabled={Boolean(motivoCicloTravado)}
            disabledReason={motivoCicloTravado ?? undefined}
          >
            <div className="grid w-72 gap-2">
              <select name="modalidade_compra" defaultValue="fundacao" className="h-9 rounded-md border border-input bg-card px-2 text-sm">
                <option value="fundacao">Fundação</option>
                <option value="universidade">Universidade</option>
                <option value="outra">Outra instituição</option>
              </select>
              <input
                name="instituicao_destino"
                required
                defaultValue={controlado ? "FUNPAR" : undefined}
                placeholder="Instituição de destino"
                className="h-9 rounded-md border border-input bg-card px-2 text-sm"
              />
              <input
                name="protocolo_externo"
                placeholder="Protocolo/referência externa"
                className="h-9 rounded-md border border-input bg-card px-2 text-sm"
              />
            </div>
          </Botao>
        </>
      )}

      {["aprovado_para_compra", "compra_fechada", "encaminhado_instituicao"].includes(status) && podeConfirmarEntrega && (
        <Botao pedidoId={pedidoId} action={confirmarEntregaPedidoInterno} label="Confirmar entrega (serviço prestado)" variant="outline">
          <input
            name="observacao"
            aria-label="Observação da entrega (opcional)"
            placeholder="Observação (opcional)"
            className="h-9 w-56 rounded-md border border-input bg-card px-2 text-sm"
          />
        </Botao>
      )}

      {["compra_fechada", "encaminhado_instituicao"].includes(status) && podeGerir && (
        <Botao
          pedidoId={pedidoId}
          action={marcarAguardandoPagamentoNf}
          label="Aguardar pagamento/NF"
          disabled={Boolean(pendenciaPagamento)}
          disabledReason={pendenciaPagamento ?? undefined}
        />
      )}

      {["aprovado_para_compra", "compra_fechada", "encaminhado_instituicao"].includes(status) && podeGerir && pendenciaPagamento && (
        <Botao
          pedidoId={pedidoId}
          action={registrarExcecaoPagamento}
          label="Registrar exceção (pagar antes)"
          variant="outline"
          comentarioPlaceholder="Acordo: com quem, o quê e por quê"
        />
      )}

      {status === "aguardando_pagamento_nf" && podeGerir && (
        <>
          <Botao
            pedidoId={pedidoId}
            action={concluirCompra}
            label="Concluir compra"
            disabled={semDocumentoFiscal}
            disabledReason={semDocumentoFiscal ? "Anexe a nota fiscal (ou o boleto ou comprovante) acima para concluir." : undefined}
          />
        </>
      )}

      {podeCancelar && (
        <Botao
          pedidoId={pedidoId}
          action={cancelarPedidoInterno}
          label="Cancelar"
          variant="danger"
          comentarioPlaceholder="Motivo obrigatório"
        />
      )}
    </div>
  );
}
