-- 0195 — Tira a chave estrangeira de pedidos_internos.projeto_solicitado_id.
--
-- A 0194 criou a coluna projeto_solicitado_id com chave estrangeira para
-- projetos. Com duas chaves entre pedidos_internos e projetos (projeto_id e
-- projeto_solicitado_id), a API (PostgREST) deixou de saber qual usar em
-- "pedidos_internos ... projetos(nome)" e passou a recusar a leitura com
-- PGRST201 ("more than one relationship was found"). As telas de Pedidos leem
-- o projeto assim, inclusive a versão 2.5.1 que estava no ar em 15/12/2026.
--
-- O que esta migration faz: remove só a chave estrangeira da coluna nova. A
-- coluna, o índice e os dados ficam. O app não lê o projeto por essa coluna
-- com junção; ele usa o id e a lista de projetos que já carrega.
--
-- Sem a chave, apagar um projeto não limpa mais a coluna sozinho: o gatilho
-- abaixo faz esse papel (o mesmo efeito do "on delete set null" da 0194).
--
-- Não destrutiva. Para voltar (não recomendado, volta o PGRST201):
--   alter table public.pedidos_internos
--     add constraint pedidos_internos_projeto_solicitado_id_fkey
--     foreign key (projeto_solicitado_id) references public.projetos(id) on delete set null;

begin;

alter table public.pedidos_internos
  drop constraint if exists pedidos_internos_projeto_solicitado_id_fkey;

create or replace function kontrol_private.limpar_projeto_solicitado()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.pedidos_internos
     set projeto_solicitado_id = null
   where projeto_solicitado_id = old.id;
  return old;
end;
$$;

revoke all on function kontrol_private.limpar_projeto_solicitado() from public, anon;

drop trigger if exists projetos_limpar_projeto_solicitado on public.projetos;
create trigger projetos_limpar_projeto_solicitado
  after delete on public.projetos
  for each row execute function kontrol_private.limpar_projeto_solicitado();

-- a API relê o esquema na hora, sem esperar o próximo ciclo
notify pgrst, 'reload schema';

commit;
