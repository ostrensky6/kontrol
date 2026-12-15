-- SOMENTE banco descartável local. Valida a 0196: Solicitante, Administrativo,
-- Coordenador de projeto, Coordenador de campo / laboratório, Supervisor e
-- Administrador; Compra, Cadastro e Gestor fora; backup guardado e fechado.
-- Tudo termina no ROLLBACK final.
\if :{?kontrol_test_local}
\else
  \echo '0196: falta acknowledgement de banco descartável local.'
  \quit 3
\endif
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
declare
  v_uid uuid := md5('kontrol-0196-area')::uuid;
  v_n integer;
begin
  if inet_server_addr() is not null
     and inet_server_addr() not in ('127.0.0.1'::inet, '::1'::inet) then
    raise exception '0196: alvo não local';
  end if;

  -- Catálogo e níveis
  if not kontrol_private.papel_catalogado('coordenador_area')
     or kontrol_private.papel_catalogado('gestor')
     or kontrol_private.papel_catalogado('compra')
     or kontrol_private.papel_catalogado('cadastro') then
    raise exception '0196: catálogo de funções divergente';
  end if;
  if kontrol_private.nivel_papel('coordenador_area') <> kontrol_private.nivel_papel('coordenador')
     or kontrol_private.nivel_papel('gestor') <> 2
     or kontrol_private.nivel_papel('compra') <> 0
     or kontrol_private.nivel_papel('supervisor') <= kontrol_private.nivel_papel('gestor') then
    raise exception '0196: níveis divergentes';
  end if;

  -- Categorias
  select count(*) into v_n from public.permissoes_categorias where papel in ('compra', 'cadastro', 'gestor');
  if v_n <> 0 then raise exception '0196: sobrou categoria de função que saiu'; end if;
  if not exists (select 1 from public.permissoes_categorias where papel = 'coordenador_area') then
    raise exception '0196: categoria Coordenador de campo / laboratório ausente';
  end if;
  if exists (select 1 from public.perfis where papel in ('compra', 'cadastro', 'gestor'))
     or exists (select 1 from public.usuarios_pre_aprovados where papel in ('compra', 'cadastro', 'gestor')) then
    raise exception '0196: sobrou pessoa em função que saiu';
  end if;

  -- Backup fechado para a API
  if to_regclass('kontrol_private.backup_0196_perfis') is null
     or to_regclass('kontrol_private.backup_0196_categorias') is null
     or to_regclass('kontrol_private.backup_0196_pre_aprovados') is null
     or to_regclass('kontrol_private.backup_0196_funcoes') is null then
    raise exception '0196: backup ausente';
  end if;
  if has_table_privilege('authenticated', 'kontrol_private.backup_0196_perfis', 'SELECT')
     or has_table_privilege('anon', 'kontrol_private.backup_0196_perfis', 'SELECT') then
    raise exception '0196: backup exposto';
  end if;

  -- Nenhuma função ficou com a lista antiga
  select count(*) into v_n
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'kontrol_private')
     and p.proname not in ('nivel_papel', 'nivel_nomeacao', 'gerar_reposicao_automatica')
     and p.prosrc ~ '''gestor''';
  if v_n <> 0 then raise exception '0196: % função(ões) ainda citam o Gestor', v_n; end if;

  -- A função nova passa pela caixinha e não pelos vínculos de projeto
  insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
          'ts-0196-area@example.invalid', now(), now());
  update public.perfis set papel = 'coordenador_area', suspenso = false, senha_provisoria = false,
         permissoes = '{}'::jsonb
   where id = v_uid;
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  if public.current_papel() is distinct from 'coordenador_area' then
    raise exception '0196: identidade divergente';
  end if;
  if not kontrol_private.tem_permissao_efetiva('pedido.aprovar')
     or not kontrol_private.tem_permissao_efetiva('insumos.editar')
     or kontrol_private.tem_permissao_efetiva('orcamentos.pessoal')
     or kontrol_private.tem_permissao_efetiva('compras.aprovar')
     or kontrol_private.tem_permissao_efetiva('projetos.editar') then
    raise exception '0196: caixinhas do Coordenador de campo / laboratório divergentes';
  end if;
  if not public.papel_minimo('coordenador') or public.papel_minimo('gestor') then
    raise exception '0196: papel mínimo do Coordenador de campo / laboratório divergente';
  end if;
  if not kontrol_private.pode_agir_no_projeto(null) then
    raise exception '0196: pode_agir_no_projeto sem projeto deveria liberar';
  end if;
end $$;

rollback;
