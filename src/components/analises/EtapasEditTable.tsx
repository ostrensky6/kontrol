"use client";

import { useState } from "react";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { CellCheck, CellInput, Field, dangerIconButtonClass, editButtonClass, editablePanelClass, iconButtonClass } from "@/components/analises/CamposFicha";
import { ConfirmActionButton } from "@/components/common/ConfirmActionButton";
import { FormAcao } from "@/components/common/FormAcao";
import { adicionarEtapa, atualizarEtapa, removerEtapa } from "@/lib/actions/receita";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type EtapaEditRowData = {
  id: number;
  ordem: number | null;
  nome_etapa: string | null;
  nome_atividade: string | null;
  execucoes_por_dia: number | null;
  amostras_por_execucao: number | null;
  tempo_maquina_h: number | null;
  tempo_bancada_h: number | null;
  tipo_limitacao: string | null;
  atividade_opcional: boolean | null;
  /** materiais da análise que entram nesta etapa */
  materiais?: number;
};

function formId(id: number) {
  return `etapa-form-${id}`;
}

export function EtapasEditTable({
  codigo,
  titulo,
  etapas,
  emptyText,
  showAddForm = false,
  podeEditar = true,
}: {
  codigo: string;
  titulo: string;
  etapas: EtapaEditRowData[];
  emptyText?: string;
  showAddForm?: boolean;
  /** sem a permissão "Editar análises": só consulta */
  podeEditar?: boolean;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);

  return (
    <>
      <h3 className="mt-5 text-xs font-semibold text-muted-foreground first:mt-0">{titulo}</h3>
      {etapas.map((etapa) => (
        <FormAcao key={etapa.id} id={formId(etapa.id)} action={atualizarEtapa} aoConcluir={() => setEditingId(null)} />
      ))}
      {etapas.length > 0 ? (
        <div className="mt-2 overflow-x-auto">
          <Table grade>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Ordem</TableHead>
                <TableHead>Etapa</TableHead>
                <TableHead>Atividade</TableHead>
                <TableHead>Exec/dia</TableHead>
                <TableHead>Amostras/exec.</TableHead>
                <TableHead>Máquina h</TableHead>
                <TableHead>Bancada h</TableHead>
                <TableHead>Limitação</TableHead>
                <TableHead>Opcional</TableHead>
                {podeEditar && <TableHead>Ações</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {etapas.map((etapa) => (
                <EtapaRow
                  // sair da edição sem salvar volta aos valores gravados
                  key={`${etapa.id}-${editingId === etapa.id}`}
                  codigo={codigo}
                  etapa={etapa}
                  editing={editingId === etapa.id}
                  onEdit={() => setEditingId(etapa.id)}
                  onCancel={() => setEditingId(null)}
                  podeEditar={podeEditar}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{emptyText ?? "Nenhuma etapa cadastrada."}</p>
      )}

      {showAddForm && podeEditar && <AdicionarEtapaForm codigo={codigo} />}
    </>
  );
}

function EtapaRow({
  codigo,
  etapa,
  editing,
  onEdit,
  onCancel,
  podeEditar,
}: {
  codigo: string;
  etapa: EtapaEditRowData;
  editing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  podeEditar: boolean;
}) {
  const id = formId(etapa.id);

  return (
    <TableRow>
      <TableCell className="text-center tabular-nums">{etapa.ordem ?? "-"}</TableCell>
      <TableCell>
        <input type="hidden" form={id} name="codigo_analise" value={codigo} />
        <input type="hidden" form={id} name="id" value={etapa.id} />
        <CellInput formId={id} name="nome_etapa" rotulo="Etapa" defaultValue={etapa.nome_etapa} editing={editing} />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="nome_atividade" rotulo="Atividade" defaultValue={etapa.nome_atividade} editing={editing} />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="execucoes_por_dia" rotulo="Execuções por dia" defaultValue={etapa.execucoes_por_dia} step="0.0001" editing={editing} numeric />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="amostras_por_execucao" rotulo="Amostras por execução" defaultValue={etapa.amostras_por_execucao} step="0.0001" editing={editing} numeric />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="tempo_maquina_h" rotulo="Horas de máquina" defaultValue={etapa.tempo_maquina_h} step="0.0001" editing={editing} numeric />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="tempo_bancada_h" rotulo="Horas de bancada" defaultValue={etapa.tempo_bancada_h} step="0.0001" editing={editing} numeric />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="tipo_limitacao" rotulo="Limitação" defaultValue={etapa.tipo_limitacao} editing={editing} />
      </TableCell>
      <TableCell className="text-center">
        <CellCheck formId={id} name="atividade_opcional" rotulo="Etapa opcional" marcado={Boolean(etapa.atividade_opcional)} editing={editing} />
      </TableCell>
      {podeEditar && (
      <TableCell className="whitespace-nowrap">
        <div className="flex justify-center gap-1">
          {!editing ? (
            <button type="button" className={editButtonClass} onClick={onEdit} title="Editar etapa" aria-label="Editar etapa">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <button form={id} className={iconButtonClass} title="Salvar etapa" aria-label="Salvar etapa">
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button type="button" className={editButtonClass} onClick={onCancel} title="Cancelar edição" aria-label="Cancelar edição">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <ConfirmActionButton
                action={removerEtapa}
                fields={{ codigo_analise: codigo, id: etapa.id }}
                trigger={
                  <>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">Remover etapa</span>
                  </>
                }
                titulo="Remover etapa"
                mensagem={`Remover a etapa "${etapa.nome_etapa ?? "etapa"} / ${etapa.nome_atividade ?? "atividade"}" desta análise?${etapa.materiais ? ` ${etapa.materiais === 1 ? "O material dela continua" : `Os ${etapa.materiais} materiais dela continuam`} em Insumos, sem etapa: escolha outra para ${etapa.materiais === 1 ? "ele" : "eles"}, porque é o lote da etapa que divide o que é cobrado por execução.` : ""}`}
                confirmLabel="Remover"
                triggerClassName={dangerIconButtonClass}
              />
            </>
          )}
        </div>
      </TableCell>
      )}
    </TableRow>
  );
}

function AdicionarEtapaForm({ codigo }: { codigo: string }) {
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-semibold">Adicionar etapa</h3>
      <FormAcao action={adicionarEtapa} className={`mt-4 border-dashed ${editablePanelClass}`}>
        <input type="hidden" name="codigo_analise" value={codigo} />
        <div className="grid items-end gap-1.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(120px,1.15fr)_minmax(140px,1.35fr)_70px_repeat(4,minmax(74px,0.7fr))_minmax(104px,0.9fr)_36px]">
          <Field name="nome_etapa" label="Nova etapa" />
          <Field name="nome_atividade" label="Atividade" />
          <Field name="ordem" label="Ordem" type="number" step="1" />
          <Field name="execucoes_por_dia" label="Exec/dia" type="number" step="0.0001" />
          <Field name="amostras_por_execucao" label="Amostras/exec." type="number" step="0.0001" />
          <Field name="tempo_maquina_h" label="Máquina h" type="number" step="0.0001" />
          <Field name="tempo_bancada_h" label="Bancada h" type="number" step="0.0001" />
          <Field name="tipo_limitacao" label="Limitação" />
          <button className={iconButtonClass} title="Adicionar etapa" aria-label="Adicionar etapa">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </FormAcao>
    </div>
  );
}

