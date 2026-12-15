-- 0196: nova organização das funções (pedido do Antonio, 15/12/2026).
--
-- * Laboratório passa a se chamar Solicitante e Coordenador passa a se chamar
--   Coordenador de projeto. Só o nome na tela muda: as chaves 'laboratorio' e
--   'coordenador' ficam, porque dezenas de funções, políticas e avisos usam
--   essas chaves.
-- * Função nova: Coordenador de campo / laboratório (chave 'coordenador_area'),
--   nível 1 (como o Coordenador de projeto). Nasce com as caixinhas do
--   Coordenador de projeto menos: editar projetos, emitir e cancelar
--   orçamentos, valores de pessoal e aprovar e cancelar compras. A aprovação da
--   etapa do laboratório ou do campo continua pela tabela coordenacoes_area;
--   a função não muda quem aprova. Não entra nos vínculos de projeto.
-- * Saem Compra, Cadastro e Gestor. Quem estava em Compra ou Cadastro passa a
--   Administrativo; quem era Gestor passa a Supervisor. Ninguém ganha nem perde
--   caixinha: onde a categoria nova difere da antiga, a pessoa recebe a caixinha
--   individual com o valor da categoria antiga (as caixinhas individuais que já
--   tinha continuam valendo). O que muda por função, além das caixinhas: o
--   Supervisor não precisa estar ligado ao projeto e decide disputas de reserva.
-- * Os níveis antigos continuam em nivel_papel ('gestor' = 2, 'compra' e
--   'cadastro' = 0), como 'tecnico' na 0146: avisos antigos com
--   papel_destino = 'gestor' e guardas papel_minimo('gestor') seguem valendo
--   para Supervisor e Administrador.
--
-- Backup: kontrol_private.backup_0196_perfis, backup_0196_pre_aprovados e
-- backup_0196_categorias guardam função e caixinhas de antes.
-- Rollback (só depois de conferir quem mudou de função desde então):
--   1. CHECKs voltam à lista da 0180;
--   2. insert into public.permissoes_categorias select papel, permissoes
--        from kontrol_private.backup_0196_categorias on conflict (papel) do update
--        set permissoes = excluded.permissoes;
--   3. update public.perfis p set papel = b.papel, permissoes = b.permissoes
--        from kontrol_private.backup_0196_perfis b where b.id = p.id;
--      update public.usuarios_pre_aprovados u set papel = b.papel
--        from kontrol_private.backup_0196_pre_aprovados b where b.id = u.id;
--   4. funções reescritas aqui voltam à definição guardada em
--      kontrol_private.backup_0196_funcoes (coluna definicao);
--   5. delete from public.permissoes_categorias where papel = 'coordenador_area'.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '180s';

do $$
begin
  if to_regclass('public.coordenacoes_area') is null
     or to_regprocedure('kontrol_private.responsavel_compras(text)') is null
     or not exists (select 1 from public.permissoes_categorias where papel = 'administrativo')
     or not exists (select 1 from public.permissoes_categorias where papel = 'supervisor') then
    raise exception '0196: requer as migrations 0169, 0173 e 0180';
  end if;
end $$;

-- ---- 1. Backup -------------------------------------------------------------------------
create table kontrol_private.backup_0196_perfis as
  select id, email, nome, papel, permissoes, suspenso, now() as copiado_em
    from public.perfis;
create table kontrol_private.backup_0196_pre_aprovados as
  select id, email, papel, permissoes, now() as copiado_em
    from public.usuarios_pre_aprovados;
create table kontrol_private.backup_0196_categorias as
  select papel, permissoes, now() as copiado_em
    from public.permissoes_categorias;
create table kontrol_private.backup_0196_funcoes (
  assinatura text primary key,
  definicao text not null,
  copiado_em timestamptz not null default now()
);

revoke all on kontrol_private.backup_0196_perfis, kontrol_private.backup_0196_pre_aprovados,
  kontrol_private.backup_0196_categorias, kontrol_private.backup_0196_funcoes
  from public, anon, authenticated;

comment on table kontrol_private.backup_0196_perfis is
  '0196: função e caixinhas de cada pessoa antes da troca de funções (rollback).';

-- ---- 2. CHECKs de transição (antigas + nova) --------------------------------------------
alter table public.perfis drop constraint perfis_papel_check,
  add constraint perfis_papel_check check (papel in
    ('laboratorio','compra','cadastro','administrativo','gestor','coordenador','coordenador_area','supervisor','admin'));
alter table public.usuarios_pre_aprovados drop constraint usuarios_pre_aprovados_papel_check,
  add constraint usuarios_pre_aprovados_papel_check check (papel in
    ('laboratorio','compra','cadastro','administrativo','gestor','coordenador','coordenador_area','supervisor','admin'));
alter table public.permissoes_categorias drop constraint permissoes_categorias_papel_check,
  add constraint permissoes_categorias_papel_check check (papel in
    ('laboratorio','compra','cadastro','administrativo','gestor','coordenador','coordenador_area','supervisor','admin'));

-- ---- 3. Categoria nova ------------------------------------------------------------------
insert into public.permissoes_categorias (papel, permissoes)
select 'coordenador_area',
       c.permissoes || jsonb_build_object(
         'projetos.editar', false,
         'orcamentos.emitir', false,
         'orcamentos.cancelar', false,
         'orcamentos.pessoal', false,
         'orcamento.parametros.editar', false,
         'orcamentos.fundos', false,
         'orcamentos.modelos', false,
         'compras.aprovar', false,
         'compras.cancelar', false,
         'compras.conduzir', false,
         'tecnicos.salario.ver', false)
  from public.permissoes_categorias c
 where c.papel = 'coordenador'
on conflict (papel) do nothing;

-- ---- 4. Pessoas: nova função com as mesmas caixinhas ------------------------------------
-- Para cada chave em que a categoria antiga e a nova diferem, a pessoa recebe a
-- caixinha individual com o valor antigo, salvo se já tinha uma individual.
create temporary table de_para_0196 (antigo text primary key, novo text not null) on commit drop;
insert into de_para_0196 values ('compra', 'administrativo'), ('cadastro', 'administrativo'), ('gestor', 'supervisor');

update public.perfis p
   set papel = m.novo,
       permissoes = coalesce(p.permissoes, '{}'::jsonb) || coalesce((
         select jsonb_object_agg(k.chave, coalesce(ca.permissoes -> k.chave, 'false'::jsonb))
           from (select jsonb_object_keys(coalesce(ca.permissoes, '{}'::jsonb)) as chave
                 union
                 select jsonb_object_keys(coalesce(cn.permissoes, '{}'::jsonb))) k
          where not (coalesce(p.permissoes, '{}'::jsonb) ? k.chave)
            and coalesce(ca.permissoes -> k.chave, 'false'::jsonb)
                is distinct from coalesce(cn.permissoes -> k.chave, 'false'::jsonb)
       ), '{}'::jsonb)
  from de_para_0196 m
  left join public.permissoes_categorias ca on ca.papel = m.antigo
  left join public.permissoes_categorias cn on cn.papel = m.novo
 where p.papel = m.antigo;

update public.usuarios_pre_aprovados u
   set papel = m.novo,
       permissoes = coalesce(u.permissoes, '{}'::jsonb) || coalesce((
         select jsonb_object_agg(k.chave, coalesce(ca.permissoes -> k.chave, 'false'::jsonb))
           from (select jsonb_object_keys(coalesce(ca.permissoes, '{}'::jsonb)) as chave
                 union
                 select jsonb_object_keys(coalesce(cn.permissoes, '{}'::jsonb))) k
          where not (coalesce(u.permissoes, '{}'::jsonb) ? k.chave)
            and coalesce(ca.permissoes -> k.chave, 'false'::jsonb)
                is distinct from coalesce(cn.permissoes -> k.chave, 'false'::jsonb)
       ), '{}'::jsonb)
  from de_para_0196 m
  left join public.permissoes_categorias ca on ca.papel = m.antigo
  left join public.permissoes_categorias cn on cn.papel = m.novo
 where u.papel = m.antigo;

-- Conferência: ninguém mudou o resultado de nenhuma caixinha conhecida.
do $$
declare
  v_diferencas integer;
begin
  select count(*) into v_diferencas
    from public.perfis p
    join kontrol_private.backup_0196_perfis b on b.id = p.id
    join de_para_0196 m on m.antigo = b.papel
    cross join lateral (
      select jsonb_object_keys(coalesce(c.permissoes, '{}'::jsonb)) as chave
        from public.permissoes_categorias c where c.papel in (m.antigo, m.novo)
    ) k
    left join kontrol_private.backup_0196_categorias ca on ca.papel = m.antigo
    left join public.permissoes_categorias cn on cn.papel = m.novo
   where coalesce(b.permissoes -> k.chave, ca.permissoes -> k.chave, 'false'::jsonb)
         is distinct from coalesce(p.permissoes -> k.chave, cn.permissoes -> k.chave, 'false'::jsonb);
  if v_diferencas > 0 then
    raise exception '0196: % caixinha(s) mudariam de valor na troca de função', v_diferencas;
  end if;
end $$;

-- ---- 5. Categorias que saem e CHECKs finais ---------------------------------------------
delete from public.permissoes_categorias where papel in ('compra', 'cadastro', 'gestor');

alter table public.perfis drop constraint perfis_papel_check,
  add constraint perfis_papel_check check (papel in
    ('laboratorio','administrativo','coordenador','coordenador_area','supervisor','admin'));
alter table public.usuarios_pre_aprovados drop constraint usuarios_pre_aprovados_papel_check,
  add constraint usuarios_pre_aprovados_papel_check check (papel in
    ('laboratorio','administrativo','coordenador','coordenador_area','supervisor','admin'));
alter table public.permissoes_categorias drop constraint permissoes_categorias_papel_check,
  add constraint permissoes_categorias_papel_check check (papel in
    ('laboratorio','administrativo','coordenador','coordenador_area','supervisor','admin'));

-- ---- 6. Nível e catálogo ----------------------------------------------------------------
create or replace function kontrol_private.nivel_papel(p_papel text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_papel
    when 'admin' then 4
    when 'supervisor' then 3
    when 'coordenador' then 1
    when 'coordenador_area' then 1
    when 'laboratorio' then 0
    when 'administrativo' then 0
    -- chaves que saíram (0146 e 0196): valem para avisos e guardas antigas
    when 'gestor' then 2
    when 'compra' then 0
    when 'cadastro' then 0
    when 'tecnico' then 0
  end;
$$;

comment on function kontrol_private.nivel_papel(text) is
  'Nível da função (0196): laboratorio (Solicitante)/administrativo 0, coordenador (de projeto)/coordenador_area 1, supervisor 3, admin 4. Chaves que saíram: gestor 2, compra/cadastro/tecnico 0. Desconhecido: NULL.';

create or replace function kontrol_private.papel_catalogado(p_papel text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_papel in
    ('laboratorio','administrativo','coordenador','coordenador_area','supervisor','admin'), false);
$$;

-- ---- 7. Funções que listam as funções ---------------------------------------------------
-- Mesma técnica da 0146/0151/0180: troca o texto exato da lista e recria.
-- A definição anterior fica em backup_0196_funcoes.
create function pg_temp.trocar_lista_0196(p_antiga text, p_nova text, p_minimo integer)
returns void
language plpgsql
as $$
declare
  v_fn record;
  v_total integer := 0;
begin
  for v_fn in
    select p.oid, p.oid::regprocedure::text as assinatura, pg_get_functiondef(p.oid) as definicao
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'kontrol_private') and p.prokind = 'f'
       and p.prosrc like '%' || p_antiga || '%'
  loop
    insert into kontrol_private.backup_0196_funcoes (assinatura, definicao)
    values (v_fn.assinatura, v_fn.definicao) on conflict (assinatura) do nothing;
    execute replace(v_fn.definicao, p_antiga, p_nova);
    v_total := v_total + 1;
  end loop;
  if v_total < p_minimo then
    raise exception '0196: esperava ao menos % função(ões) com %, achou %', p_minimo, p_antiga, v_total;
  end if;
end $$;

-- tem_permissao_efetiva, tem_permissao_do_usuario e pode_editar_cadastro
select pg_temp.trocar_lista_0196(
  '(''laboratorio'', ''compra'', ''cadastro'', ''administrativo'', ''coordenador'', ''gestor'', ''supervisor'')',
  '(''laboratorio'', ''administrativo'', ''coordenador'', ''coordenador_area'', ''supervisor'')',
  3);

-- vínculos de projeto: só o Coordenador de projeto (o Gestor saiu)
select pg_temp.trocar_lista_0196('(''coordenador'', ''gestor'')', '(''coordenador'')', 3);
select pg_temp.trocar_lista_0196('(''coordenador'',''gestor'')', '(''coordenador'')', 1);
select pg_temp.trocar_lista_0196(
  'Vínculo explícito exige Coordenador ou Gestor.',
  'Vínculo explícito exige Coordenador de projeto.',
  1);

-- consumo manual de insumos: quem registra
select pg_temp.trocar_lista_0196(
  '(''laboratorio'',''gestor'',''coordenador'',''supervisor'',''admin'')',
  '(''laboratorio'',''coordenador'',''coordenador_area'',''supervisor'',''admin'')',
  1);

-- Nenhuma lista com as funções que saíram pode ter sobrado (avisos com
-- papel_destino = 'gestor' são por nível e continuam valendo).
do $$
declare
  v_sobra text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into v_sobra
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'kontrol_private') and p.prokind = 'f'
     and p.proname not in ('nivel_papel', 'nivel_nomeacao', 'gerar_reposicao_automatica')
     and p.prosrc ~ '''gestor''';
  if v_sobra is not null then
    raise exception '0196: ainda há funções com as funções que saíram: %', v_sobra;
  end if;
end $$;

commit;
