"use client";

import { useState } from "react";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { Campo, CellInput, dangerIconButtonClass, editButtonClass, editablePanelClass, iconButtonClass, inputClass } from "@/components/analises/CamposFicha";
import { ConfirmActionButton } from "@/components/common/ConfirmActionButton";
import { FormAcao } from "@/components/common/FormAcao";
import {
  adicionarEquipamento,
  atualizarEquipamentoAnalise,
  removerEquipamento,
} from "@/lib/actions/receita";
import { formatCurrency, formatNumber } from "@/lib/formatters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type EquipamentoEditRowData = {
  id: number;
  nome: string;
  peso_alocacao: number | null;
  quantidade: number | null;
  custo_unitario: number | null;
  vida_util_anos: number | null;
  percentual_manutencao_anual: number | null;
  manutencao_anual_fixa: number | null;
  possui: boolean | null;
};

export type EquipamentoOption = {
  id: number;
  label: string;
};

function formId(id: number) {
  return `equipamento-form-${id}`;
}

function fmt(value: number | null | undefined) {
  return value == null ? "-" : formatNumber(value);
}

export function EquipamentosEditTable({
  codigo,
  equipamentos,
  opcoes,
  podeEditar = true,
}: {
  codigo: string;
  equipamentos: EquipamentoEditRowData[];
  opcoes: EquipamentoOption[];
  /** sem a permissão "Editar análises": só consulta */
  podeEditar?: boolean;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);

  return (
    <>
      {equipamentos.map((equipamento) => (
        <FormAcao
          key={equipamento.id}
          id={formId(equipamento.id)}
          action={atualizarEquipamentoAnalise}
          aoConcluir={() => setEditingId(null)}
        />
      ))}
      {equipamentos.length > 0 ? (
        <div className="mt-2 overflow-x-auto">
          <Table grade>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Equipamento</TableHead>
                <TableHead>Peso</TableHead>
                <TableHead>Qtd.</TableHead>
                <TableHead>Custo unit.</TableHead>
                <TableHead>Vida útil</TableHead>
                <TableHead>Manutenção</TableHead>
                <TableHead>Disponível</TableHead>
                {podeEditar && <TableHead>Ações</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {equipamentos.map((equipamento) => (
                <EquipamentoRow
                  // sair da edição sem salvar volta aos valores gravados
                  key={`${equipamento.id}-${editingId === equipamento.id}`}
                  codigo={codigo}
                  equipamento={equipamento}
                  editing={editingId === equipamento.id}
                  onEdit={() => setEditingId(equipamento.id)}
                  onCancel={() => setEditingId(null)}
                  podeEditar={podeEditar}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Nenhum equipamento com peso positivo vinculado a esta análise.</p>
      )}
      {podeEditar && <AdicionarEquipamentoForm codigo={codigo} opcoes={opcoes} />}
    </>
  );
}

function EquipamentoRow({
  codigo,
  equipamento,
  editing,
  onEdit,
  onCancel,
  podeEditar,
}: {
  codigo: string;
  equipamento: EquipamentoEditRowData;
  editing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  podeEditar: boolean;
}) {
  const id = formId(equipamento.id);
  const manutencao =
    equipamento.manutencao_anual_fixa != null
      ? formatCurrency(equipamento.manutencao_anual_fixa)
      : equipamento.percentual_manutencao_anual != null
        ? // o cadastro guarda a fração (0,1), e a pessoa lê a porcentagem (10%)
          `${fmt(equipamento.percentual_manutencao_anual * 100)}% ao ano`
        : "-";

  return (
    <TableRow>
      <TableCell>
        <input type="hidden" form={id} name="codigo_analise" value={codigo} />
        <input type="hidden" form={id} name="id" value={equipamento.id} />
        {equipamento.nome}
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="peso_alocacao" rotulo="Peso" step="0.0001" defaultValue={equipamento.peso_alocacao} editing={editing} numeric />
      </TableCell>
      <TableCell className="text-right tabular-nums">{fmt(equipamento.quantidade)}</TableCell>
      <TableCell className="text-right tabular-nums">
        {equipamento.custo_unitario != null ? formatCurrency(equipamento.custo_unitario) : "-"}
      </TableCell>
      <TableCell>{equipamento.vida_util_anos ? `${fmt(equipamento.vida_util_anos)} anos` : "-"}</TableCell>
      <TableCell>{manutencao}</TableCell>
      <TableCell>{equipamento.possui ? "Sim" : "Não informado"}</TableCell>
      {podeEditar && (
      <TableCell className="whitespace-nowrap">
        <div className="flex justify-center gap-1">
          {!editing ? (
            <button type="button" className={editButtonClass} onClick={onEdit} title="Editar peso" aria-label="Editar peso">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <button form={id} className={iconButtonClass} title="Salvar peso" aria-label="Salvar peso">
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button type="button" className={editButtonClass} onClick={onCancel} title="Cancelar edição" aria-label="Cancelar edição">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <ConfirmActionButton
                action={removerEquipamento}
                fields={{ codigo_analise: codigo, id: equipamento.id }}
                trigger={
                  <>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">Remover equipamento</span>
                  </>
                }
                titulo="Remover equipamento"
                mensagem={`Remover "${equipamento.nome}" desta análise?`}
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

function AdicionarEquipamentoForm({ codigo, opcoes }: { codigo: string; opcoes: EquipamentoOption[] }) {
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-semibold">Adicionar equipamento</h3>
      <FormAcao action={adicionarEquipamento} className={`mt-4 border-dashed ${editablePanelClass}`}>
        <input type="hidden" name="codigo_analise" value={codigo} />
        <div className="grid items-end gap-1.5 sm:grid-cols-[minmax(220px,1fr)_96px_36px]">
          <Campo label="Equipamento">
            <select name="equipamento_id" className={inputClass}>
              <option value="">Selecione</option>
              {opcoes.map((opcao) => (
                <option key={opcao.id} value={opcao.id}>
                  {opcao.label}
                </option>
              ))}
            </select>
          </Campo>
          <Campo label="Peso">
            <input name="peso_alocacao" type="number" step="0.0001" defaultValue="1" className={inputClass} />
          </Campo>
          <button className={iconButtonClass} title="Adicionar equipamento" aria-label="Adicionar equipamento">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </FormAcao>
    </div>
  );
}
