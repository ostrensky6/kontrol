-- SOMENTE banco descartável local. Valida a 0199: as sete funções novas nascem
-- como no plano, a leitura dos documentos do pedido só é gravada pelo servidor e
-- segue a permissão do pedido, e os pares de insumos conferidos seguem as
-- permissões do cadastro. Tudo termina no ROLLBACK final.
\if :{?kontrol_test_local}
\else
  \echo '0199: falta acknowledgement de banco descartável local.'
  \quit 3
\endif
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create function pg_temp.como(p_rotulo text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', md5('kontrol-0199-' || p_rotulo)::uuid::text, true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', md5('kontrol-0199-' || p_rotulo)::uuid,
                      'email', 'ts-0199-' || p_rotulo || '@example.invalid',
                      'role', 'authenticated')::text, true);
end $$;
grant execute on function pg_temp.como(text) to authenticated;

do $$
declare
  v_rotulo text;
  v_pedido bigint;
  v_anexo bigint;
  v_a bigint;
  v_b bigint;
begin
  if inet_server_addr() is not null
     and inet_server_addr() not in ('127.0.0.1'::inet, '::1'::inet) then
    raise exception '0199: alvo não local';
  end if;

  -- Nota fiscal e texto da proposta nascem desligados; as outras cinco, ligadas
  if (select string_agg(funcao, ',' order by funcao) from public.ia_funcoes
       where not ligada and funcao <> 'resumir_projeto') is distinct from 'ler_nota_fiscal,texto_proposta'
     or (select count(*) from public.ia_funcoes where ligada and funcao in (
           'comparar_orcamentos', 'ler_rotulo', 'insumos_duplicados', 'perguntas', 'prioridade_reposicao')) <> 5 then
    raise exception '0199: estado inicial das funções divergente';
  end if;
  begin
    insert into public.ia_funcoes (funcao) values ('funcao_inventada');
    raise exception '0199: aceitou função fora da lista';
  exception when check_violation then null;
  end;

  if has_table_privilege('anon', 'public.pedidos_internos_leituras', 'SELECT')
     or has_table_privilege('authenticated', 'public.pedidos_internos_leituras', 'INSERT')
     or has_table_privilege('authenticated', 'public.pedidos_internos_leituras', 'UPDATE')
     or has_table_privilege('authenticated', 'public.pedidos_internos_leituras', 'DELETE')
     or not has_table_privilege('service_role', 'public.pedidos_internos_leituras', 'INSERT')
     or has_table_privilege('anon', 'public.insumos_pares_distintos', 'SELECT')
     or has_table_privilege('authenticated', 'public.insumos_pares_distintos', 'UPDATE')
     or has_column_privilege('authenticated', 'public.insumos_pares_distintos', 'marcado_por', 'INSERT') then
    raise exception '0199: tabelas com privilégio errado';
  end if;

  foreach v_rotulo in array array['edita', 've', 'nada'] loop
    insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', md5('kontrol-0199-' || v_rotulo)::uuid,
            'authenticated', 'authenticated', 'ts-0199-' || v_rotulo || '@example.invalid', now(), now());
    -- a permissão da pessoa vence a da função
    update public.perfis
       set papel = 'laboratorio', suspenso = false, senha_provisoria = false,
           permissoes = (select jsonb_object_agg(chave, false) from unnest(array[
             'cadastros.ver', 'insumos.editar', 'pedido.ver', 'pedido.criar', 'pedido.aprovar',
             'compras.ver', 'recebimento.ver', 'compras.solicitar', 'compras.aprovar', 'compras.receber', 'compras.cancelar']) chave)
           || case v_rotulo
                when 'edita' then '{"insumos.editar": true, "pedido.ver": true}'::jsonb
                when 've' then '{"cadastros.ver": true}'::jsonb
                else '{}'::jsonb end
     where id = md5('kontrol-0199-' || v_rotulo)::uuid;
  end loop;

  insert into public.insumos (especificacao, unidade) values ('TS-0199 Ponteira 200 µL', 'Un') returning id into v_a;
  insert into public.insumos (especificacao, unidade) values ('TS-0199 Ponteira 200 uL', 'Un') returning id into v_b;
  insert into public.pedidos_internos (titulo, status) values ('TS-0199 pedido', 'rascunho') returning id into v_pedido;
  insert into public.pedidos_internos_anexos (pedido_interno_id, tipo, titulo, url)
  values (v_pedido, 'orcamento_previo', 'TS-0199 orçamento', 'https://example.invalid/o.pdf') returning id into v_anexo;
  perform set_config('kontrol.teste_a', least(v_a, v_b)::text, true);
  perform set_config('kontrol.teste_b', greatest(v_a, v_b)::text, true);
  perform set_config('kontrol.teste_anexo', v_anexo::text, true);
end $$;

-- ---- O servidor grava e troca a leitura
set local role service_role;
insert into public.pedidos_internos_leituras (anexo_id, tipo, dados)
values (current_setting('kontrol.teste_anexo')::bigint, 'orcamento', '{"itens": []}');
insert into public.pedidos_internos_leituras (anexo_id, tipo, dados)
values (current_setting('kontrol.teste_anexo')::bigint, 'orcamento', '{"itens": [1]}')
on conflict (anexo_id, tipo) do update set dados = excluded.dados, lida_em = now();
reset role;

-- ---- Quem edita insumos e vê pedidos
select pg_temp.como('edita');
set local role authenticated;
do $$
begin
  if (select count(*) from public.pedidos_internos_leituras
       where anexo_id = current_setting('kontrol.teste_anexo')::bigint and dados = '{"itens": [1]}') <> 1 then
    raise exception '0199: quem vê o pedido não leu a leitura do documento';
  end if;
  insert into public.insumos_pares_distintos (insumo_a, insumo_b)
  values (current_setting('kontrol.teste_a')::bigint, current_setting('kontrol.teste_b')::bigint);
  if not exists (select 1 from public.insumos_pares_distintos
                  where insumo_a = current_setting('kontrol.teste_a')::bigint
                    and marcado_por = md5('kontrol-0199-edita')::uuid) then
    raise exception '0199: par sem quem marcou';
  end if;
  begin
    insert into public.insumos_pares_distintos (insumo_a, insumo_b)
    values (current_setting('kontrol.teste_b')::bigint, current_setting('kontrol.teste_a')::bigint);
    raise exception '0199: aceitou o par ao contrário';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- ---- Quem só vê cadastros: lê os pares, não marca nem lê documentos de pedido
select pg_temp.como('ve');
set local role authenticated;
do $$
declare
  v_apagados integer;
begin
  if not exists (select 1 from public.insumos_pares_distintos where insumo_a = current_setting('kontrol.teste_a')::bigint)
     or exists (select 1 from public.pedidos_internos_leituras) then
    raise exception '0199: leitura de quem só vê cadastros divergente';
  end if;
  delete from public.insumos_pares_distintos;
  get diagnostics v_apagados = row_count;
  if v_apagados <> 0 then
    raise exception '0199: quem só vê cadastros desfez um par';
  end if;
  begin
    insert into public.insumos_pares_distintos (insumo_a, insumo_b)
    values (current_setting('kontrol.teste_a')::bigint, current_setting('kontrol.teste_b')::bigint);
    raise exception '0199: quem só vê cadastros marcou um par';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---- Sem as permissões: nada aparece
select pg_temp.como('nada');
set local role authenticated;
do $$
begin
  if exists (select 1 from public.insumos_pares_distintos) or exists (select 1 from public.pedidos_internos_leituras) then
    raise exception '0199: quem não tem permissão leu';
  end if;
end $$;
reset role;

-- ---- Auditoria do par e limpeza junto com o documento e o insumo
do $$
begin
  if not exists (select 1 from public.auditoria
                  where tabela = 'insumos_pares_distintos' and usuario = 'ts-0199-edita@example.invalid') then
    raise exception '0199: o par marcado não foi auditado';
  end if;
  delete from public.pedidos_internos_anexos where id = current_setting('kontrol.teste_anexo')::bigint;
  if exists (select 1 from public.pedidos_internos_leituras where anexo_id = current_setting('kontrol.teste_anexo')::bigint) then
    raise exception '0199: a leitura ficou depois de apagar o documento';
  end if;
end $$;

rollback;
\echo '0199: novas funções da inteligência artificial OK'
