"use client";

import { useState } from "react";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import { Campo, CellCheck, CellInput, Field, cellFieldClass, dangerIconButtonClass, editButtonClass, editablePanelClass, iconButtonClass, inputClass } from "@/components/analises/CamposFicha";
import { ConfirmActionButton } from "@/components/common/ConfirmActionButton";
import { FormAcao } from "@/components/common/FormAcao";
import { adicionarMaterial, atualizarMaterial, removerMaterial } from "@/lib/actions/receita";
import { formatCurrency } from "@/lib/formatters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type MaterialEditRowData = {
  id: number;
  nome_etapa: string;
  nome_atividade: string;
  especificacao_insumo: string | null;
  grupo_escolha: string | null;
  quantidade_por_amostra: number | null;
  unidade: string | null;
  modo_cobranca: string | null;
  preferencial: boolean | null;
  insumo_id: number | null;
  insumo_rotulo: string;
  custo_unitario: number | null;
};

export type EtapaDaFicha = { nome_etapa: string; nome_atividade: string };

export type InsumoOption = {
  id: number;
  label: string;
};

function formId(id: number) {
  return `material-form-${id}`;
}

function mesmaEtapa(a: EtapaDaFicha, b: EtapaDaFicha) {
  return a.nome_etapa === b.nome_etapa && a.nome_atividade === b.nome_atividade;
}

export function MateriaisEditTable({
  codigo,
  materiais,
  insumos,
  etapas = [],
  podeEditar = true,
}: {
  codigo: string;
  materiais: MaterialEditRowData[];
  insumos: InsumoOption[];
  /** etapas da ficha técnica, para dizer onde o material novo entra */
  etapas?: EtapaDaFicha[];
  /** sem a permissão "Editar análises": só consulta, sem editar, remover ou adicionar */
  podeEditar?: boolean;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);

  return (
    <>
      {materiais.map((material) => (
        <FormAcao key={material.id} id={formId(material.id)} action={atualizarMaterial} aoConcluir={() => setEditingId(null)} />
      ))}
      <div className="mt-2 overflow-x-auto">
        <Table grade>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Etapa</TableHead>
              <TableHead>Atividade</TableHead>
              <TableHead>Material técnico</TableHead>
              <TableHead>Item de estoque</TableHead>
              <TableHead>Qtd/amostra</TableHead>
              <TableHead>Unidade</TableHead>
              <TableHead>Cobrança</TableHead>
              <TableHead>Grupo</TableHead>
              <TableHead>Pref.</TableHead>
              <TableHead>Custo unit.</TableHead>
              {podeEditar && <TableHead>Ações</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {materiais.map((material) => (
              <MaterialRow
                // sair da edição sem salvar volta aos valores gravados
                key={`${material.id}-${editingId === material.id}`}
                codigo={codigo}
                material={material}
                insumos={insumos}
                etapas={etapas}
                editing={editingId === material.id}
                onEdit={() => setEditingId(material.id)}
                onCancel={() => setEditingId(null)}
                podeEditar={podeEditar}
              />
            ))}
          </TableBody>
        </Table>
      </div>
      {podeEditar && <AdicionarMaterialForm codigo={codigo} insumos={insumos} etapas={etapas} />}
    </>
  );
}

function MaterialRow({
  codigo,
  material,
  insumos,
  etapas,
  editing,
  onEdit,
  onCancel,
  podeEditar,
}: {
  codigo: string;
  material: MaterialEditRowData;
  insumos: InsumoOption[];
  etapas: EtapaDaFicha[];
  editing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  podeEditar: boolean;
}) {
  const id = formId(material.id);
  const [etapa, setEtapa] = useState<EtapaDaFicha>({ nome_etapa: material.nome_etapa, nome_atividade: material.nome_atividade });
  const foraDaFicha = etapas.length > 0 && !etapas.some((opcao) => mesmaEtapa(opcao, material));

  return (
    <TableRow>
      <TableCell>
        {editing && etapas.length > 0 ? (
          <>
            <select
              aria-label="Etapa da ficha técnica"
              value={foraDaFicha && mesmaEtapa(etapa, material) ? -1 : etapas.findIndex((opcao) => mesmaEtapa(opcao, etapa))}
              onChange={(evento) => setEtapa(etapas[Number(evento.target.value)] ?? material)}
              className={`${cellFieldClass} w-44`}
            >
              {foraDaFicha && <option value={-1}>{material.nome_etapa} (fora da ficha)</option>}
              {etapas.map((opcao, indice) => (
                <option key={`${opcao.nome_etapa}|${opcao.nome_atividade}|${indice}`} value={indice}>
                  {opcao.nome_etapa} / {opcao.nome_atividade}
                </option>
              ))}
            </select>
            <input type="hidden" form={id} name="nome_etapa" value={etapa.nome_etapa} />
            <input type="hidden" form={id} name="nome_atividade" value={etapa.nome_atividade} />
          </>
        ) : (
          <>
            {material.nome_etapa}
            {foraDaFicha && (
              <span
                className="ml-1 whitespace-nowrap rounded bg-warning-soft px-1 text-[11px] font-medium text-warning-strong"
                title="Esta etapa não está na ficha técnica. O insumo cobrado por execução é dividido pelo lote da análise. Edite o material e escolha a etapa."
              >
                fora da ficha
              </span>
            )}
          </>
        )}
      </TableCell>
      <TableCell>{etapa.nome_atividade}</TableCell>
      <TableCell>
        <input type="hidden" form={id} name="codigo_analise" value={codigo} />
        <input type="hidden" form={id} name="id" value={material.id} />
        <CellInput formId={id} name="especificacao_insumo" rotulo="Material técnico" defaultValue={material.especificacao_insumo} editing={editing} />
      </TableCell>
      <TableCell>
        <CellSelect formId={id} name="insumo_id" value={material.insumo_id} label={material.insumo_rotulo} options={insumos} editing={editing} />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="quantidade_por_amostra" rotulo="Quantidade por amostra" step="0.000001" defaultValue={material.quantidade_por_amostra} editing={editing} numeric />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="unidade" rotulo="Unidade" defaultValue={material.unidade} editing={editing} largura="w-16" />
      </TableCell>
      <TableCell>
        <ModoSelect formId={id} value={material.modo_cobranca ?? ""} editing={editing} />
      </TableCell>
      <TableCell>
        <CellInput formId={id} name="grupo_escolha" rotulo="Grupo" defaultValue={material.grupo_escolha} editing={editing} largura="w-20" />
      </TableCell>
      <TableCell className="text-center">
        <CellCheck formId={id} name="preferencial" rotulo="Preferencial" marcado={Boolean(material.preferencial)} editing={editing} />
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {material.custo_unitario != null ? formatCurrency(material.custo_unitario) : "-"}
      </TableCell>
      {podeEditar && (
      <TableCell className="whitespace-nowrap">
        <div className="flex justify-center gap-1">
          {!editing ? (
            <button type="button" className={editButtonClass} onClick={onEdit} title="Editar material" aria-label="Editar material">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <button form={id} className={iconButtonClass} title="Salvar material" aria-label="Salvar material">
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button type="button" className={editButtonClass} onClick={onCancel} title="Cancelar edição" aria-label="Cancelar edição">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <ConfirmActionButton
                action={removerMaterial}
                fields={{ codigo_analise: codigo, id: material.id }}
                trigger={
                  <>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="sr-only">Remover material</span>
                  </>
                }
                titulo="Remover material"
                mensagem={`Remover "${material.especificacao_insumo ?? "material"}" desta análise?`}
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

function CellSelect({
  formId,
  name,
  value,
  label,
  options,
  editing,
}: {
  formId: string;
  name: string;
  value: number | null;
  label: string;
  options: InsumoOption[];
  editing: boolean;
}) {
  if (!editing) return <span className="block max-w-56">{label}</span>;
  const atualAusente = value != null && !options.some((option) => option.id === value);

  return (
    <select form={formId} name={name} aria-label="Item de estoque" defaultValue={value ?? ""} className={`${cellFieldClass} w-48`}>
      <option value="">Sem vínculo</option>
      {atualAusente && <option value={value}>{label} (inativo)</option>}
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function ModoSelect({ formId, value, editing }: { formId: string; value: string; editing: boolean }) {
  if (!editing) return <span>{value === "por_execucao" ? "por execução" : "por amostra"}</span>;

  return (
    <select form={formId} name="modo_cobranca" aria-label="Cobrança" defaultValue={value || "por_amostra"} className={`${cellFieldClass} w-28`}>
      <option value="por_amostra">por amostra</option>
      <option value="por_execucao">por execução</option>
    </select>
  );
}

/**
 * Etapa em que o material entra: escolhida entre as da ficha técnica, porque é o
 * lote dela que divide o insumo cobrado por execução. Sem etapa cadastrada, texto livre.
 */
function CamposEtapa({ etapas }: { etapas: EtapaDaFicha[] }) {
  const [escolhida, setEscolhida] = useState(0);
  if (etapas.length === 0) {
    return (
      <>
        <Field name="nome_etapa" label="Etapa" />
        <Field name="nome_atividade" label="Atividade" />
      </>
    );
  }
  const etapa = etapas[escolhida] ?? etapas[0];
  return (
    <Campo label="Etapa da ficha técnica" className="md:col-span-2">
      <select value={escolhida} onChange={(evento) => setEscolhida(Number(evento.target.value))} className={inputClass}>
        {etapas.map((opcao, indice) => (
          <option key={`${opcao.nome_etapa}|${opcao.nome_atividade}`} value={indice}>
            {opcao.nome_etapa} / {opcao.nome_atividade}
          </option>
        ))}
      </select>
      <input type="hidden" name="nome_etapa" value={etapa.nome_etapa} />
      <input type="hidden" name="nome_atividade" value={etapa.nome_atividade} />
    </Campo>
  );
}

function AdicionarMaterialForm({ codigo, insumos, etapas }: { codigo: string; insumos: InsumoOption[]; etapas: EtapaDaFicha[] }) {
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-sm font-semibold">Adicionar material</h3>
      <FormAcao action={adicionarMaterial} className={`mt-4 border-dashed ${editablePanelClass}`}>
        <input type="hidden" name="codigo_analise" value={codigo} />
        <div className="grid items-end gap-1.5 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-[minmax(90px,0.9fr)_minmax(100px,1fr)_minmax(120px,1.25fr)_minmax(150px,1.45fr)_minmax(76px,0.7fr)_64px_minmax(76px,0.8fr)_minmax(104px,0.9fr)_36px]">
          <CamposEtapa etapas={etapas} />
          <Field name="especificacao_insumo" label="Material técnico" />
          <Campo label="Item de estoque">
            <select name="insumo_id" className={inputClass}>
              <option value="">Sem vínculo</option>
              {insumos.map((insumo) => (
                <option key={insumo.id} value={insumo.id}>
                  {insumo.label}
                </option>
              ))}
            </select>
          </Campo>
          <Field name="quantidade_por_amostra" label="Qtd/amostra" type="number" step="0.000001" />
          <Field name="unidade" label="Unidade" />
          <Field name="grupo_escolha" label="Grupo" />
          <Campo label="Cobrança">
            <select name="modo_cobranca" className={inputClass}>
              <option value="por_amostra">por amostra</option>
              <option value="por_execucao">por execução</option>
            </select>
          </Campo>
          <button className={iconButtonClass} title="Adicionar material" aria-label="Adicionar material">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </FormAcao>
    </div>
  );
}

