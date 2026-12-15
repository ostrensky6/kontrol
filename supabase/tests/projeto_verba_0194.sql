-- Executar apenas em banco descartavel, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0194: projeto da verba, escolhido pelo financeiro na aprovação do pedido
-- (relatório de ajustes da Rafaela de 14/12/2026; decisão de Antonio em 15/12/2026).
--   * o financeiro aprova com a fonte de pagamento e o projeto da verba;
--   * sem indicar projeto, vale o projeto do pedido (quem chama do jeito antigo
--     continua funcionando);
--   * trocado, o projeto do pedido passa a ser o da verba: a aprovação seguinte
--     é do coordenador desse projeto, que também recebe o aviso; o projeto que
--     quem pediu indicou fica guardado;
--   * a devolução e o reenvio depois da troca não recomeçam as aprovações;
--   * projeto inexistente, concluído, cancelado ou sem coordenador é recusado;
--   * as colunas novas só são gravadas pela RPC; se quem pediu trocar o
--     projeto no ajuste, a escolha anterior do financeiro deixa de valer;
--   * a compra formal que já existia acompanha o projeto da verba.
-- Tudo e revertido no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function kontrol_private.hoje_brasilia() returns date
  language sql stable set search_path = '' as $$ select date '2026-11-05' $$;

create function pg_temp.como(p_rotulo text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', md5('kontrol-0194-' || p_rotulo)::uuid::text, true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', md5('kontrol-0194-' || p_rotulo)::uuid,
                      'email', 'ts-0194-' || p_rotulo || '@example.invalid',
                      'role', 'authenticated')::text, true);
end $$;

create function pg_temp.uid(p_rotulo text) returns uuid language sql as $$
  select md5('kontrol-0194-' || p_rotulo)::uuid
$$;

create function pg_temp.id(p_chave text) returns bigint language sql as $$
  select current_setting('t0194.' || p_chave)::bigint
$$;

create function pg_temp.exigir_erro(p_sql text, p_codigo text, p_trecho text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception '0194: deveria falhar (%): %', p_codigo, p_sql;
exception when others then
  if sqlstate <> p_codigo or sqlerrm not like '%' || p_trecho || '%' then
    raise exception '0194: erro inesperado em "%": % %', p_sql, sqlstate, sqlerrm;
  end if;
end $$;

create function pg_temp.conferir(p_ok boolean, p_texto text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then
    raise exception '0194: %', p_texto;
  end if;
end $$;

-- pedido já na vez do financeiro (gravado pelo owner), com um item de serviço
create function pg_temp.pedido(p_chave text, p_projeto bigint, p_status text default 'aguardando_financeiro',
                               p_solicitado bigint default null) returns void language plpgsql as $$
declare v_id bigint;
begin
  insert into public.pedidos_internos (titulo, status, solicitante, projeto_id, natureza, objetivo, justificativa,
                                       area_id, fluxo, aprovacao_area_em, aprovacao_area_por,
                                       validacao_projeto_id, projeto_solicitado_id, coordenador_projeto_nome)
  values ('TS-0194 ' || p_chave, p_status, 'ts-0194-solic@example.invalid', p_projeto,
          'diaria', 'projeto', 'Teste do projeto da verba.', pg_temp.id('area'), 2, now(), 'ts-0194-labc@example.invalid',
          p_projeto, p_solicitado, 'TS-0194 guardado')
  returning id into v_id;
  insert into public.pedidos_internos_itens (pedido_interno_id, tipo, especificacao, quantidade, unidade)
  values (v_id, 'servico', 'TS-0194 item', 1, 'un');
  perform set_config('t0194.' || p_chave, v_id::text, true);
end $$;

-- a decisão como o app chama, na vez do financeiro
create function pg_temp.aprovar_financeiro(p_chave text, p_projeto text default null) returns jsonb language plpgsql as $$
begin
  return public.decidir_aprovacao_pedido(
    pg_temp.id(p_chave), 'aprovado', null,
    jsonb_build_object('fonte_recurso', 'Ineo')
      || case when p_projeto is null then '{}'::jsonb else jsonb_build_object('projeto_verba_id', p_projeto) end);
end $$;

-- ---- 1. Estrutura ----------------------------------------------------------------------------
do $$
begin
  if (select count(*) from information_schema.columns
       where table_schema = 'public' and table_name = 'pedidos_internos'
         and (column_name, data_type) in (('projeto_solicitado_id', 'bigint'),
                                          ('projeto_verba_definido_em', 'timestamp with time zone'),
                                          ('projeto_verba_definido_por', 'text'))) <> 3 then
    raise exception '0194: faltam as colunas do projeto da verba em pedidos_internos';
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.pedidos_internos'::regclass and contype = 'f'
                    and conname = 'pedidos_internos_projeto_solicitado_id_fkey'
                    and confrelid = 'public.projetos'::regclass and confdeltype = 'n') then
    raise exception '0194: projeto_solicitado_id deveria apontar para projetos, com on delete set null';
  end if;
  if not exists (select 1 from pg_trigger
                  where tgrelid = 'public.pedidos_internos'::regclass
                    and tgname = 'pedidos_internos_guardar_projeto_verba'
                    and tgfoid = 'kontrol_private.guardar_projeto_verba()'::regprocedure
                    -- antes, por linha, em INSERT e UPDATE
                    and tgtype & 1 = 1 and tgtype & 2 = 2 and tgtype & 4 = 4 and tgtype & 16 = 16) then
    raise exception '0194: falta o gatilho que guarda as colunas do projeto da verba';
  end if;
  if not (select prosecdef from pg_proc where oid = 'public.decidir_aprovacao_pedido(bigint, text, text, jsonb)'::regprocedure)
     or (select proconfig from pg_proc where oid = 'public.decidir_aprovacao_pedido(bigint, text, text, jsonb)'::regprocedure)
        is distinct from array['search_path=""'] then
    raise exception '0194: decidir_aprovacao_pedido deveria continuar security definer com search_path vazio';
  end if;
  if has_function_privilege('anon', 'public.decidir_aprovacao_pedido(bigint, text, text, jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.decidir_aprovacao_pedido(bigint, text, text, jsonb)', 'execute')
     or has_function_privilege('anon', 'kontrol_private.guardar_projeto_verba()', 'execute') then
    raise exception '0194: privilégios das funções diferentes do esperado';
  end if;
end $$;

-- ---- pessoas, projetos, laboratório e insumo --------------------------------------------------
do $$
declare
  v_rotulo text;
  v_id bigint;
begin
  -- solic: pede (Laboratório); labc: coordena o laboratório; fin: função
  -- Administrativo, sem "Conduzir a compra inteira" (ajuste por pessoa);
  -- coorda e coordb: coordenam os projetos A e B; conduz: Coordenador com
  -- "Conduzir a compra inteira"
  foreach v_rotulo in array array['solic', 'labc', 'fin', 'coorda', 'coordb', 'conduz'] loop
    insert into auth.users(instance_id, id, aud, role, email, raw_app_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', pg_temp.uid(v_rotulo), 'authenticated', 'authenticated',
            'ts-0194-' || v_rotulo || '@example.invalid', '{"cadastrado_pelo_admin": true}'::jsonb, now(), now());
    update public.perfis
       set nome = 'TS-0194 ' || v_rotulo,
           papel = case v_rotulo when 'fin' then 'administrativo'
                                 when 'solic' then 'laboratorio' when 'labc' then 'laboratorio'
                                 else 'coordenador' end,
           suspenso = false, senha_provisoria = false,
           permissoes = case v_rotulo
             when 'fin' then '{"compras.conduzir": false}'::jsonb
             when 'conduz' then '{"pedido.aprovar": true, "compras.conduzir": true}'::jsonb
             else '{}'::jsonb end
     where id = pg_temp.uid(v_rotulo);
  end loop;
  -- ninguém mais responde pelo administrativo neste teste: só a função Administrativo
  update public.responsaveis_compras set usuario_id = null, substituto_id = null;
  update public.perfis set suspenso = true where papel = 'administrativo' and id <> pg_temp.uid('fin');

  insert into public.projetos (nome, coordenador_id) values ('TS-0194 A', pg_temp.uid('coorda')) returning id into v_id;
  perform set_config('t0194.a', v_id::text, true);
  insert into public.projetos (nome, coordenador_id) values ('TS-0194 B', pg_temp.uid('coordb')) returning id into v_id;
  perform set_config('t0194.b', v_id::text, true);
  insert into public.projetos (nome) values ('TS-0194 sem coordenador') returning id into v_id;
  perform set_config('t0194.semcoord', v_id::text, true);
  insert into public.projetos (nome, coordenador_id, status) values ('TS-0194 cancelado', pg_temp.uid('coordb'), 'cancelado')
  returning id into v_id;
  perform set_config('t0194.cancelado', v_id::text, true);
  insert into public.projetos (nome, coordenador_id, status) values ('TS-0194 concluído', pg_temp.uid('coordb'), 'concluido')
  returning id into v_id;
  perform set_config('t0194.concluido', v_id::text, true);

  insert into public.coordenacoes_area (nome, coordenador_id) values ('TS-0194 laboratório', pg_temp.uid('labc'))
  returning id into v_id;
  perform set_config('t0194.area', v_id::text, true);
  insert into public.insumos (especificacao, unidade, ativo) values ('TS-0194 luva', 'cx', true) returning id into v_id;
  perform set_config('t0194.insumo', v_id::text, true);

  perform pg_temp.pedido('igual', pg_temp.id('a'));
  perform pg_temp.pedido('recusas', pg_temp.id('a'));
  perform pg_temp.pedido('semprojeto', null);
  perform pg_temp.pedido('compra', pg_temp.id('a'));
  perform pg_temp.pedido('conduz', pg_temp.id('a'));
  perform pg_temp.pedido('volta', pg_temp.id('b'), 'aguardando_financeiro', pg_temp.id('a'));
  perform pg_temp.pedido('mantem', pg_temp.id('b'), 'aguardando_financeiro', pg_temp.id('a'));
  perform pg_temp.pedido('ajuste', pg_temp.id('b'), 'ajuste_solicitante', pg_temp.id('a'));
  update public.pedidos_internos
     set projeto_verba_definido_em = now(), projeto_verba_definido_por = 'ts-0194-fin@example.invalid'
   where id = pg_temp.id('ajuste');

  -- compra formal que já existia, ligada ao pedido "compra"
  insert into public.pedidos_compra (projeto_id, solicitante, status, observacao)
  values (pg_temp.id('a'), 'ts-0194-solic@example.invalid', 'solicitado', 'TS-0194 compra ligada')
  returning id into v_id;
  perform set_config('t0194.compra_formal', v_id::text, true);
  update public.pedidos_internos set pedido_compra_id = v_id where id = pg_temp.id('compra');
end $$;

-- ---- 2. Do envio à aprovação do coordenador do projeto da verba ------------------------------
select pg_temp.como('solic');
set local role authenticated;
do $$
declare
  v_id bigint;
begin
  -- colunas do projeto da verba informadas na criação são ignoradas
  insert into public.pedidos_internos (titulo, status, solicitante, projeto_id, natureza, objetivo, justificativa, area_id,
                                       projeto_solicitado_id, projeto_verba_definido_em, projeto_verba_definido_por)
  values ('TS-0194 fluxo', 'rascunho', 'ts-0194-solic@example.invalid', pg_temp.id('a'),
          'material_consumo_geral', 'projeto', 'Teste do projeto da verba.', pg_temp.id('area'),
          pg_temp.id('b'), now(), 'invasor')
  returning id into v_id;
  insert into public.pedidos_internos_itens (pedido_interno_id, tipo, especificacao, quantidade, unidade, insumo_id, orcamento_previo)
  values (v_id, 'material', 'TS-0194 luva', 2, 'cx', pg_temp.id('insumo'), 45);
  perform set_config('t0194.fluxo', v_id::text, true);
end $$;
-- quem pediu não grava o projeto da verba pela API
select pg_temp.exigir_erro(
  format('update public.pedidos_internos set projeto_solicitado_id = %s where id = %s', pg_temp.id('b'), pg_temp.id('fluxo')),
  '42501', 'O projeto da verba é definido pelo financeiro');
select pg_temp.exigir_erro(
  format('update public.pedidos_internos set projeto_verba_definido_por = %L where id = %s', 'invasor', pg_temp.id('fluxo')),
  '42501', 'O projeto da verba é definido pelo financeiro');
select public.enviar_pedido_interno(pg_temp.id('fluxo'));
reset role;
select pg_temp.conferir(
  (select projeto_solicitado_id is null and projeto_verba_definido_em is null and projeto_verba_definido_por is null
          and status = 'aguardando_area' and validacao_projeto_id = pg_temp.id('a')
     from public.pedidos_internos where id = pg_temp.id('fluxo')),
  'criado por quem pediu, o pedido não deveria nascer com projeto da verba definido');

select pg_temp.como('labc');
set local role authenticated;
select public.decidir_aprovacao_pedido(pg_temp.id('fluxo'), 'aprovado');
reset role;

-- o financeiro aprova com a fonte e troca o projeto: A (pedido) -> B (verba)
select pg_temp.como('fin');
set local role authenticated;
do $$
declare
  v jsonb;
begin
  v := pg_temp.aprovar_financeiro('fluxo', pg_temp.id('b')::text);
  perform pg_temp.conferir(
    v ->> 'status_destino' = 'aguardando_projeto' and (v ->> 'projeto_verba_id')::bigint = pg_temp.id('b')
    and v ->> 'projeto_verba_nome' = 'TS-0194 B' and (v ->> 'projeto_verba_trocado')::boolean,
    'a resposta deveria informar o projeto da verba escolhido: ' || v::text);
  -- a tela passa a apontar o coordenador do projeto da verba
  perform pg_temp.conferir(
    (public.aprovadores_pedido_interno(pg_temp.id('fluxo')) -> 'coordenador' -> 'ids') ? pg_temp.uid('coordb')::text
    and not (public.aprovadores_pedido_interno(pg_temp.id('fluxo')) -> 'coordenador' -> 'ids') ? pg_temp.uid('coorda')::text,
    'quem aprova pelo projeto deveria ser o coordenador do projeto da verba');
end $$;
reset role;
do $$
declare
  v record;
begin
  select * into v from public.pedidos_internos where id = pg_temp.id('fluxo');
  perform pg_temp.conferir(
    v.status = 'aguardando_projeto' and v.projeto_id = pg_temp.id('b') and v.projeto_solicitado_id = pg_temp.id('a')
    and v.validacao_projeto_id = pg_temp.id('b') and v.fonte_recurso = 'Ineo'
    and v.projeto_verba_definido_em is not null and v.projeto_verba_definido_por = 'ts-0194-fin@example.invalid',
    'o pedido deveria passar a ser do projeto da verba, guardando o projeto pedido: ' || row_to_json(v)::text);
  -- o coordenador guardado no pedido (cabeçalho, lista e termo) é o do projeto da verba
  perform pg_temp.conferir(
    v.coordenador_projeto_nome = 'TS-0194 coordb' and v.coordenador_projeto_email = 'ts-0194-coordb@example.invalid',
    'o coordenador guardado no pedido deveria ser o do projeto da verba: '
      || coalesce(v.coordenador_projeto_nome, 'null') || ' / ' || coalesce(v.coordenador_projeto_email, 'null'));
  perform pg_temp.conferir(exists (
    select 1 from public.pedidos_internos_aprovacoes a
     where a.pedido_interno_id = v.id and a.status_destino = 'aguardando_projeto' and a.decisao = 'aprovado'
       and a.comentario = 'Fonte: Ineo. Projeto da verba: TS-0194 B (o pedido foi aberto para TS-0194 A).'),
    'o histórico deveria dizer o projeto da verba e o projeto pedido');
  perform pg_temp.conferir(exists (
    select 1 from public.eventos_status e
     where e.entidade = 'pedido_interno' and e.entidade_id = v.id and e.para_status = 'aguardando_projeto'
       and e.observacao like '%Projeto da verba: TS-0194 B (o pedido foi aberto para TS-0194 A).%'),
    'o evento da etapa deveria dizer o projeto da verba');
  -- o aviso da etapa já sai para o coordenador do projeto da verba
  perform pg_temp.conferir(exists (
    select 1 from public.notificacoes n
     where n.entidade_tipo = 'pedido_interno' and n.entidade_id = v.id
       and n.usuario_destino = pg_temp.uid('coordb') and n.titulo like '%coordenador do projeto%'),
    'o coordenador do projeto da verba deveria ser avisado');
  perform pg_temp.conferir(not exists (
    select 1 from public.notificacoes n
     where n.entidade_tipo = 'pedido_interno' and n.entidade_id = v.id and n.usuario_destino = pg_temp.uid('coorda')),
    'o coordenador do projeto pedido não deveria ser avisado');
end $$;

-- o coordenador do projeto pedido não decide mais; o do projeto da verba decide
select pg_temp.como('coorda');
set local role authenticated;
select pg_temp.exigir_erro(format('select public.decidir_aprovacao_pedido(%s, %L)', pg_temp.id('fluxo'), 'aprovado'),
  '42501', 'Esta aprovação é de TS-0194 coordb (Coordenador do projeto TS-0194 B)');
reset role;

-- devolvido pelo coordenador da verba e reenviado sem mudança: volta para ele, com as aprovações mantidas
select pg_temp.como('coordb');
set local role authenticated;
select public.decidir_aprovacao_pedido(pg_temp.id('fluxo'), 'devolvido', 'Detalhar a justificativa no anexo.');
reset role;
select pg_temp.como('solic');
set local role authenticated;
select pg_temp.conferir(
  (public.reenvio_mantem_aprovacoes(pg_temp.id('fluxo')) ->> 'mantem')::boolean,
  'a troca do projeto pelo financeiro não deveria contar como mudança no reenvio: '
    || public.reenvio_mantem_aprovacoes(pg_temp.id('fluxo'))::text);
select pg_temp.conferir(
  public.enviar_pedido_interno(pg_temp.id('fluxo')) ->> 'status_destino' = 'aguardando_projeto',
  'o reenvio deveria voltar para o coordenador do projeto da verba');
reset role;
select pg_temp.conferir(
  (select status = 'aguardando_projeto' and projeto_id = pg_temp.id('b') and projeto_solicitado_id = pg_temp.id('a')
          and aprovacao_financeiro_em is not null and projeto_verba_definido_em is not null
     from public.pedidos_internos where id = pg_temp.id('fluxo')),
  'depois do reenvio, o projeto da verba e as aprovações deveriam continuar');
select pg_temp.como('coordb');
set local role authenticated;
select pg_temp.conferir(
  public.decidir_aprovacao_pedido(pg_temp.id('fluxo'), 'aprovado') ->> 'status_destino' = 'aguardando_cotacao',
  'aprovado pelo coordenador do projeto da verba, o pedido deveria ir para a cotação');
reset role;

-- ---- 3. Sem indicar projeto, vale o projeto do pedido ----------------------------------------
select pg_temp.como('fin');
set local role authenticated;
do $$
declare
  v jsonb;
begin
  v := pg_temp.aprovar_financeiro('igual');
  perform pg_temp.conferir(
    v ->> 'status_destino' = 'aguardando_projeto' and (v ->> 'projeto_verba_id')::bigint = pg_temp.id('a')
    and not (v ->> 'projeto_verba_trocado')::boolean,
    'sem indicar projeto, a resposta deveria manter o projeto do pedido: ' || v::text);
end $$;
reset role;
select pg_temp.conferir(
  (select projeto_id = pg_temp.id('a') and projeto_solicitado_id is null and validacao_projeto_id = pg_temp.id('a')
          and projeto_verba_definido_em is not null and projeto_verba_definido_por = 'ts-0194-fin@example.invalid'
          and coordenador_projeto_nome = 'TS-0194 guardado'
     from public.pedidos_internos where id = pg_temp.id('igual')),
  'sem indicar projeto, o pedido deveria continuar no mesmo projeto, com o mesmo coordenador guardado');
select pg_temp.conferir(exists (
  select 1 from public.pedidos_internos_aprovacoes a
   where a.pedido_interno_id = pg_temp.id('igual') and a.decisao = 'aprovado'
     and a.comentario = 'Fonte: Ineo. Projeto da verba: TS-0194 A.'),
  'o histórico deveria registrar o projeto da verba mesmo sem troca');

-- ---- 4. Projeto que não serve é recusado, e o pedido fica como estava ------------------------
select pg_temp.como('fin');
set local role authenticated;
select pg_temp.exigir_erro($$select pg_temp.aprovar_financeiro('recusas', 'abc')$$, '22023', 'Projeto da verba inválido');
select pg_temp.exigir_erro($$select pg_temp.aprovar_financeiro('recusas', '-1')$$, '22023', 'Projeto da verba inválido');
select pg_temp.exigir_erro($$select pg_temp.aprovar_financeiro('recusas', '999999999999')$$, '22023', 'não existe mais');
select pg_temp.exigir_erro(format('select pg_temp.aprovar_financeiro(%L, %L)', 'recusas', pg_temp.id('cancelado')),
  '22023', 'O projeto "TS-0194 cancelado" está cancelado');
select pg_temp.exigir_erro(format('select pg_temp.aprovar_financeiro(%L, %L)', 'recusas', pg_temp.id('concluido')),
  '22023', 'O projeto "TS-0194 concluído" está concluído');
-- a mesma regra do envio: sem coordenador ativo, o pedido não segue
select pg_temp.exigir_erro(format('select pg_temp.aprovar_financeiro(%L, %L)', 'recusas', pg_temp.id('semcoord')),
  '22023', 'O projeto "TS-0194 sem coordenador" não tem coordenador cadastrado');
reset role;
-- quem conduz a compra inteira escolhe mesmo assim (decide depois como substituto), como no envio
select pg_temp.como('conduz');
set local role authenticated;
select pg_temp.aprovar_financeiro('conduz', pg_temp.id('semcoord')::text);
reset role;
select pg_temp.conferir(
  (select status = 'aguardando_projeto' and projeto_id = pg_temp.id('semcoord') and projeto_solicitado_id = pg_temp.id('a')
          and projeto_verba_definido_por = 'ts-0194-conduz@example.invalid'
     from public.pedidos_internos where id = pg_temp.id('conduz')),
  'quem conduz a compra inteira deveria poder indicar projeto sem coordenador');
select pg_temp.conferir(
  (select status = 'aguardando_financeiro' and projeto_id = pg_temp.id('a') and projeto_solicitado_id is null
          and projeto_verba_definido_em is null and fonte_recurso is null
     from public.pedidos_internos where id = pg_temp.id('recusas')),
  'depois das recusas, o pedido deveria continuar na vez do financeiro, sem mudança');

-- ---- 5. Pedido aberto sem projeto ------------------------------------------------------------
select pg_temp.como('fin');
set local role authenticated;
select pg_temp.aprovar_financeiro('semprojeto', pg_temp.id('b')::text);
reset role;
select pg_temp.conferir(
  (select projeto_id = pg_temp.id('b') and projeto_solicitado_id is null and projeto_verba_definido_em is not null
     from public.pedidos_internos where id = pg_temp.id('semprojeto')),
  'o pedido sem projeto deveria receber o projeto da verba');
select pg_temp.conferir(exists (
  select 1 from public.pedidos_internos_aprovacoes a
   where a.pedido_interno_id = pg_temp.id('semprojeto') and a.decisao = 'aprovado'
     and a.comentario = 'Fonte: Ineo. Projeto da verba: TS-0194 B (o pedido foi aberto sem projeto).'),
  'o histórico deveria dizer que o pedido foi aberto sem projeto');

-- ---- 6. Compra formal que já existia acompanha o projeto -------------------------------------
select pg_temp.como('fin');
set local role authenticated;
select pg_temp.aprovar_financeiro('compra', pg_temp.id('b')::text);
reset role;
select pg_temp.conferir(
  (select projeto_id = pg_temp.id('b') from public.pedidos_compra where id = pg_temp.id('compra_formal')),
  'a compra formal ligada deveria passar para o projeto da verba');

-- ---- 7. Segunda passagem pelo financeiro -----------------------------------------------------
-- pedido que já tinha a verba em B (aberto para A): mantendo, continua B e guarda A;
-- voltando para A, deixa de haver projeto diferente guardado
select pg_temp.como('fin');
set local role authenticated;
select pg_temp.aprovar_financeiro('mantem');
select pg_temp.aprovar_financeiro('volta', pg_temp.id('a')::text);
reset role;
select pg_temp.conferir(
  (select projeto_id = pg_temp.id('b') and projeto_solicitado_id = pg_temp.id('a')
     from public.pedidos_internos where id = pg_temp.id('mantem'))
  and exists (select 1 from public.pedidos_internos_aprovacoes a
               where a.pedido_interno_id = pg_temp.id('mantem') and a.decisao = 'aprovado'
                 and a.comentario = 'Fonte: Ineo. Projeto da verba: TS-0194 B (o pedido foi aberto para TS-0194 A).'),
  'mantida a verba, o projeto pedido deveria continuar guardado');
select pg_temp.conferir(
  (select projeto_id = pg_temp.id('a') and projeto_solicitado_id is null and validacao_projeto_id = pg_temp.id('a')
     from public.pedidos_internos where id = pg_temp.id('volta')),
  'de volta ao projeto pedido, não deveria sobrar projeto diferente guardado');

-- ---- 8. Quem pediu troca o projeto no ajuste: a escolha do financeiro deixa de valer ----------
select pg_temp.como('solic');
set local role authenticated;
select pg_temp.exigir_erro(
  format('update public.pedidos_internos set projeto_solicitado_id = null where id = %s', pg_temp.id('ajuste')),
  '42501', 'O projeto da verba é definido pelo financeiro');
update public.pedidos_internos set justificativa = 'Teste do projeto da verba, corrigido.' where id = pg_temp.id('ajuste');
reset role;
select pg_temp.conferir(
  (select projeto_id = pg_temp.id('b') and projeto_solicitado_id = pg_temp.id('a') and projeto_verba_definido_em is not null
     from public.pedidos_internos where id = pg_temp.id('ajuste')),
  'corrigir outro campo no ajuste não deveria mexer no projeto da verba');
select pg_temp.como('solic');
set local role authenticated;
update public.pedidos_internos set projeto_id = pg_temp.id('a') where id = pg_temp.id('ajuste');
reset role;
select pg_temp.conferir(
  (select projeto_id = pg_temp.id('a') and projeto_solicitado_id is null
          and projeto_verba_definido_em is null and projeto_verba_definido_por is null
     from public.pedidos_internos where id = pg_temp.id('ajuste')),
  'trocado o projeto por quem pediu, a escolha anterior do financeiro deveria ser limpa');

select '0194_OK';
rollback;
