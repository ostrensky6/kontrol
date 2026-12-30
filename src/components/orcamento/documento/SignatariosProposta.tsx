import { SubmitButton } from "@/components/common/SubmitButton";
import { FormEstado } from "@/components/orcamento/FormEstado";
import { Input } from "@/components/ui/input";
import { salvarSignatario } from "@/lib/actions/orcamento-textos";
import { LIMITE_NOME_ASSINANTE, LIMITE_REGISTRO_ASSINANTE } from "@/lib/orcamento/textos-proposta";

export type SignatarioTela = { id: number; nome: string; cargo: string | null; registro: string | null; ativo: boolean };

/** Lista de quem pode assinar a proposta; vale para as duas empresas. */
export function SignatariosProposta({ signatarios, podeEditar }: { signatarios: SignatarioTela[]; podeEditar: boolean }) {
  return (
    <div className="mt-3 space-y-3">
      {signatarios.map((s) => (
        <Linha key={s.id} signatario={s} podeEditar={podeEditar} />
      ))}
      {signatarios.length === 0 && <p className="text-sm text-muted-foreground">Ninguém cadastrado.</p>}
      {podeEditar && (
        <details className="rounded-md border border-dashed border-border px-3 py-2">
          <summary className="toque-texto cursor-pointer text-sm font-medium text-primary">Incluir pessoa</summary>
          <div className="mt-2">
            <Linha podeEditar />
          </div>
        </details>
      )}
    </div>
  );
}

function Linha({ signatario, podeEditar }: { signatario?: SignatarioTela; podeEditar: boolean }) {
  const id = `assina-${signatario?.id ?? "nova"}`;
  const rotulo = "text-xs font-medium text-muted-foreground";
  const quem = signatario?.nome ?? "nova pessoa";
  return (
    <FormEstado action={salvarSignatario} aria-label={`Quem assina: ${quem}`} className="grid grid-cols-12 items-end gap-x-3 gap-y-2">
      {signatario && <input type="hidden" name="id" value={signatario.id} />}
      <div className="col-span-12 sm:col-span-6">
        <label htmlFor={`${id}-nome`} className={rotulo}>Nome completo</label>
        <Input id={`${id}-nome`} name="nome" defaultValue={signatario?.nome ?? ""} maxLength={LIMITE_NOME_ASSINANTE} required disabled={!podeEditar} className="mt-1 h-8" />
      </div>
      <div className="col-span-12 sm:col-span-6">
        <label htmlFor={`${id}-cargo`} className={rotulo}>Cargo</label>
        <Input id={`${id}-cargo`} name="cargo" defaultValue={signatario?.cargo ?? ""} maxLength={LIMITE_NOME_ASSINANTE} disabled={!podeEditar} className="mt-1 h-8" />
      </div>
      <div className="col-span-6">
        <label htmlFor={`${id}-registro`} className={rotulo}>Registro profissional</label>
        <Input id={`${id}-registro`} name="registro" defaultValue={signatario?.registro ?? ""} maxLength={LIMITE_REGISTRO_ASSINANTE} placeholder="CRBio 00000/07-D" disabled={!podeEditar} className="mt-1 h-8" />
      </div>
      <div className="col-span-6 flex items-center justify-between gap-2 pb-0.5">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={signatario?.ativo ?? true} disabled={!podeEditar} className="h-4 w-4" />
          Na lista
        </label>
        {podeEditar && <SubmitButton size="sm" variant={signatario ? "outline" : "default"}>{signatario ? "Salvar" : "Incluir"}</SubmitButton>}
      </div>
    </FormEstado>
  );
}
