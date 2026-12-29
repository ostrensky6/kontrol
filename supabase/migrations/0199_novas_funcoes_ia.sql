-- 0199: novas funções da inteligência artificial (pedido do Antonio, 29/12/2026).
--
-- Uma atualização só para as sete funções do plano:
--   1. comparar os orçamentos do pedido item por item;
--   2. ler a foto do rótulo na chegada do material;
--   3. ler a nota fiscal e comparar com o pedido;
--   4. achar insumos cadastrados em duplicidade;
--   5. perguntas ao Kontrol em linguagem comum;
--   6. rascunho do texto técnico da proposta;
--   7. prioridade de reposição, com o que vai vencer.
--
-- * ia_funcoes e ia_uso aceitam os nomes novos. A nota fiscal e o texto da
--   proposta nascem desligados: mandam ao provedor um tipo de informação que o
--   Antonio ainda não liberou. As outras nascem ligadas, e continuam valendo a
--   chave geral, a chave de API e o privilégio "Usar inteligência artificial".
-- * pedidos_internos_leituras guarda o que foi lido de cada documento do pedido
--   (orçamento ou nota fiscal), para todos que veem o pedido compararem sem
--   nova consulta. Só o servidor grava; some junto com o documento. É cópia do
--   documento, não decisão: fica fora da auditoria.
-- * insumos_pares_distintos guarda os pares que alguém conferiu e disse que não
--   são o mesmo insumo, para o aviso de duplicidade não voltar.
--
-- Só cria objetos novos e amplia duas listas; nenhum dado existente muda.
-- Rollback:
--   drop table public.insumos_pares_distintos, public.pedidos_internos_leituras;
--   delete from public.ia_uso where funcao in ('comparar_orcamentos', 'ler_rotulo',
--     'ler_nota_fiscal', 'insumos_duplicados', 'perguntas', 'texto_proposta', 'prioridade_reposicao');
--   delete from public.ia_funcoes where funcao in (as mesmas sete);
--   e recriar ia_funcoes_funcao_check e ia_uso_funcao_check com a lista da 0197.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '180s';

do $$
begin
  if to_regclass('public.ia_funcoes') is null
     or to_regprocedure('kontrol_private.pode_ler_pedidos_internos()') is null
     or to_regprocedure('kontrol_private.tem_permissao_efetiva(text)') is null then
    raise exception '0199: requer as migrations 0167 e 0197';
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
                  where conrelid = 'public.ia_funcoes'::regclass and conname = 'ia_funcoes_funcao_check')
     or not exists (select 1 from pg_catalog.pg_constraint
                     where conrelid = 'public.ia_uso'::regclass and conname = 'ia_uso_funcao_check') then
    raise exception '0199: listas de funções da 0197 não encontradas';
  end if;
end $$;

-- ---- 1. Funções novas -------------------------------------------------------------------
alter table public.ia_funcoes drop constraint ia_funcoes_funcao_check;
alter table public.ia_funcoes add constraint ia_funcoes_funcao_check check (funcao in (
  'ler_orcamento', 'cadastrar_insumo', 'textos_termo', 'pedido_texto_livre', 'resumir_projeto',
  'comparar_orcamentos', 'ler_rotulo', 'ler_nota_fiscal', 'insumos_duplicados', 'perguntas',
  'texto_proposta', 'prioridade_reposicao'));

alter table public.ia_uso drop constraint ia_uso_funcao_check;
alter table public.ia_uso add constraint ia_uso_funcao_check check (funcao in (
  'teste',
  'ler_orcamento', 'cadastrar_insumo', 'textos_termo', 'pedido_texto_livre', 'resumir_projeto',
  'comparar_orcamentos', 'ler_rotulo', 'ler_nota_fiscal', 'insumos_duplicados', 'perguntas',
  'texto_proposta', 'prioridade_reposicao'));

insert into public.ia_funcoes (funcao, ligada) values
  ('comparar_orcamentos', true),
  ('ler_rotulo', true),
  ('ler_nota_fiscal', false),
  ('insumos_duplicados', true),
  ('perguntas', true),
  ('texto_proposta', false),
  ('prioridade_reposicao', true);

-- ---- 2. O que foi lido de cada documento do pedido --------------------------------------
create table public.pedidos_internos_leituras (
  anexo_id bigint not null references public.pedidos_internos_anexos (id) on delete cascade,
  tipo text not null check (tipo in ('orcamento', 'nota_fiscal')),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and octet_length(dados::text) <= 200000),
  lida_em timestamptz not null default now(),
  lida_por uuid,
  primary key (anexo_id, tipo)
);

comment on table public.pedidos_internos_leituras is
  'O que foi lido de cada orçamento ou nota fiscal do pedido, para a comparação. Gravada só pelo servidor. 0199.';

alter table public.pedidos_internos_leituras enable row level security;
revoke all on public.pedidos_internos_leituras from public, anon, authenticated, service_role;
grant select on public.pedidos_internos_leituras to authenticated;
grant select, insert, update, delete on public.pedidos_internos_leituras to service_role;

-- a mesma regra dos documentos do pedido (0167)
create policy pedidos_internos_leituras_le on public.pedidos_internos_leituras
  for select to authenticated using ((select kontrol_private.pode_ler_pedidos_internos()));

-- ---- 3. Pares de insumos conferidos: não são o mesmo ------------------------------------
create table public.insumos_pares_distintos (
  id bigint generated always as identity primary key,
  insumo_a bigint not null references public.insumos (id) on delete cascade,
  insumo_b bigint not null references public.insumos (id) on delete cascade,
  marcado_em timestamptz not null default now(),
  marcado_por uuid default auth.uid(),
  constraint insumos_pares_distintos_ordem check (insumo_a < insumo_b),
  constraint insumos_pares_distintos_unico unique (insumo_a, insumo_b)
);

create index insumos_pares_distintos_b_idx on public.insumos_pares_distintos (insumo_b);

comment on table public.insumos_pares_distintos is
  'Pares de insumos parecidos que alguém conferiu: são diferentes e não voltam ao aviso de duplicidade. 0199.';

alter table public.insumos_pares_distintos enable row level security;
revoke all on public.insumos_pares_distintos from public, anon, authenticated, service_role;
grant select on public.insumos_pares_distintos to authenticated, service_role;
-- quem marcou e quando vêm do banco, nunca da tela
grant insert (insumo_a, insumo_b) on public.insumos_pares_distintos to authenticated;
grant delete on public.insumos_pares_distintos to authenticated;

create policy insumos_pares_distintos_le on public.insumos_pares_distintos
  for select to authenticated using (
    (select kontrol_private.tem_permissao_efetiva('cadastros.ver'))
    or (select kontrol_private.tem_permissao_efetiva('insumos.editar')));
create policy insumos_pares_distintos_marca on public.insumos_pares_distintos
  for insert to authenticated with check ((select kontrol_private.tem_permissao_efetiva('insumos.editar')));
create policy insumos_pares_distintos_desfaz on public.insumos_pares_distintos
  for delete to authenticated using ((select kontrol_private.tem_permissao_efetiva('insumos.editar')));

create trigger aud_insumos_pares_distintos after insert or delete on public.insumos_pares_distintos
  for each row execute function public.fn_auditoria('id');

commit;
